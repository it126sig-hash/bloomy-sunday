use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, Manager, Window};
use windows::core::Interface;
use windows::Win32::Foundation::{HWND, LPARAM};
use windows::Win32::UI::WindowsAndMessaging::EnumWindows;

use crate::services::{
    disable_dock_appbar, enum_windows_proc, register_dock_appbar, sync_overlays,
    unregister_appbar_native,
};
use crate::state::*;
use crate::types::{
    AppInfo, AudioSessionInfo, BrightnessChangeEvent, IntRect, VirtualDesktopInfo, VolumeChangeEvent,
    WifiStatus,
};
use crate::utils::*;
use std::collections::HashMap;

#[tauri::command]
pub async fn set_menu_open(open: bool, rect: Option<IntRect>) {
    MENU_IS_OPEN.store(open, Ordering::Relaxed);
    if let Ok(mut r) = MENU_RECT.lock() {
        *r = if open { rect } else { None };
    }
}

#[tauri::command]
pub fn set_controls_overlay_visible(visible: bool) {
    crate::state::CONTROLS_OVERLAY_VISIBLE.store(visible, Ordering::Relaxed);
}

#[tauri::command]
pub async fn set_dock_hovered(hovered: bool) {
    DOCK_IS_HOVERED.store(hovered, Ordering::Relaxed);
}

#[tauri::command]
pub async fn set_notch_hovered(app: AppHandle, hovered: bool) {
    NOTCH_IS_HOVERED.store(hovered, Ordering::Relaxed);
    // Re-evaluate right away. During a native drag the webview never sees the
    // pointer leave, so waiting for the next mouse move can leave the notch
    // (and its edge-hover state) stuck expanded in peek/smart mode.
    crate::services::refresh_main_interaction(&app);
}

#[tauri::command]
pub async fn set_notch_visible(visible: bool) {
    NOTCH_IS_VISIBLE.store(visible, Ordering::Relaxed);
}

#[tauri::command]
pub fn setup_shelf_drop(app: AppHandle) {
    let first = app.clone();
    let _ = app.run_on_main_thread(move || crate::shelf::setup(&first));
    // WebView2 can create or recreate its render child after first paint;
    // re-register once it has settled so the drop target tracks the live window.
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(tokio::time::Duration::from_millis(1500)).await;
        let late = app.clone();
        let _ = app.run_on_main_thread(move || crate::shelf::setup(&late));
    });
}

/// Preview for a shelf item: a picture, the opening text, or neither (the
/// frontend then shows an icon for the file type). See shelf_preview.rs.
#[tauri::command]
pub async fn shelf_thumbnail(path: String) -> crate::shelf_preview::ShelfPreview {
    tauri::async_runtime::spawn_blocking(move || crate::shelf_preview::preview(&path))
        .await
        .unwrap_or(crate::shelf_preview::ShelfPreview {
            thumb: None,
            text: None,
            folder: false,
        })
}

/// Opens a shelf file in its default app. Uses the opener plugin's Rust API
/// directly: its JS `open_path` command additionally requires a path scope,
/// which an empty capability would deny for every file.
#[tauri::command]
pub async fn shelf_open(path: String) -> Result<(), String> {
    tauri_plugin_opener::open_path(&path, None::<&str>).map_err(|e| e.to_string())
}

/// Drops shelf entries whose files no longer exist (moved, deleted, drive
/// unplugged). Called once at startup so the shelf does not accumulate dead
/// references across sessions.
#[tauri::command]
pub async fn shelf_prune(paths: Vec<String>) -> Vec<String> {
    paths
        .into_iter()
        .filter(|p| std::path::Path::new(p).exists())
        .collect()
}

/// Generic document icon used as the native drag preview for shelf items that
/// have no thumbnail. Returned as a PNG data URI.
#[tauri::command]
pub fn shelf_drag_icon() -> Option<String> {
    use base64::Engine;

    let page = image::Rgba([246, 246, 246, 255]);
    let fold = image::Rgba([198, 198, 198, 255]);
    let line = image::Rgba([152, 152, 152, 255]);
    let mut img = image::RgbaImage::from_pixel(64, 64, image::Rgba([0, 0, 0, 0]));

    for y in 6..58u32 {
        for x in 14..50u32 {
            let in_fold = x >= 38 && y <= 18 && (x - 38) + (y - 6) >= 12;
            img.put_pixel(x, y, if in_fold { fold } else { page });
        }
    }
    for (i, y) in [22u32, 30, 38, 46].into_iter().enumerate() {
        let end = if i == 3 { 36 } else { 42 };
        for x in 20..end {
            img.put_pixel(x, y, line);
        }
    }

    let mut png_bytes: Vec<u8> = Vec::new();
    img.write_to(
        &mut std::io::Cursor::new(&mut png_bytes),
        image::ImageFormat::Png,
    )
    .ok()?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&png_bytes);
    Some(format!("data:image/png;base64,{}", b64))
}

#[tauri::command]
pub async fn update_dock_rect(rect: IntRect) {
    if let Ok(mut r) = DOCK_RECT.lock() {
        *r = Some(rect);
    }
}

#[tauri::command]
pub async fn update_notch_rect(rect: IntRect) {
    if let Ok(mut r) = NOTCH_RECT.lock() {
        *r = Some(rect);
    }
}

#[tauri::command]
pub async fn set_notch_open(open: bool) {
    crate::state::NOTCH_IS_OPEN.store(open, std::sync::atomic::Ordering::Relaxed);
}

#[tauri::command]
pub fn set_window_height(window: Window, height: f64) {
    if let Ok(scale_factor) = window.scale_factor() {
        if let Ok(physical_size) = window.inner_size() {
            let logical_width = physical_size.width as f64 / scale_factor;
            let _ = window.set_size(tauri::LogicalSize::new(logical_width, height));
        }
    }
}

#[tauri::command]
pub fn resize_settings_window(app: AppHandle, width: f64, height: f64) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.set_size(tauri::LogicalSize::new(width, height));
    }
}

#[tauri::command]
pub fn set_ignore_cursor_events(window: Window, ignore: bool) {
    let label = window.label();
    if label == "overlay" {
        crate::services::sync_overlay_ignore_state(ignore);
    } else if label == "dock" {
        crate::services::sync_dock_ignore_state(ignore);
    } else if label == "main" {
        crate::services::sync_main_ignore_state(ignore);
    }
    let _ = window.set_ignore_cursor_events(ignore);
}

#[tauri::command]
pub async fn init_dock(app: AppHandle, mode: String) {
    // Backend guard: bail if dock is disabled in settings.
    // The frontend already checks this, but settings.json may have a stale
    // value if the write didn't complete before restart. Reading here too
    // makes the dock reliably stay hidden regardless of frontend timing.
    if !dock_enabled() {
        disable_dock(&app);
        return;
    }

    if let Some(dock_win) = app.get_webview_window("dock") {
        // 1. Always show first — idempotent, required before any positioning
        if dock_win.show().is_err() {
            return;
        }
        if let Ok(hwnd) = dock_win.hwnd() {
            re_assert_topmost(hwnd);
        }

        // 2. Register as appbar (fixed) or manually position (auto-hide)
        if mode == "fixed" {
            // register_dock_appbar calls show() internally too, and handles retries
            register_dock_appbar(dock_win.clone());
        } else {
            crate::services::reposition_autohide_dock(&app, dock_win.clone());
        }

        // Fixed mode completes the taskbar handoff in register_dock_appbar_inner;
        // auto-hide mode completes it after SetWindowPos and show both succeed.
        // Reset overlap state so the overlap thread re-syncs cleanly.
        CURRENT_DOCK_OVERLAP.store(0, Ordering::Relaxed);
        let _ = app.emit("dock-overlap", false);
        // Sync the adaptive-dock signal so the dock expands immediately if a
        // maximized window is already in the foreground when it's enabled.
        let _ = app.emit(
            "dock-maximized",
            CURRENT_FOREGROUND_MAXIMIZED.load(Ordering::Relaxed),
        );
    }
}

fn disable_dock(app: &AppHandle) {
    // Clear this before showing the native taskbar: the WinEvent hook can run
    // during ShowWindow and would otherwise immediately hide it again.
    NATIVE_TASKBAR_HIDDEN.store(false, Ordering::Relaxed);
    if let Some(dock_win) = app.get_webview_window("dock") {
        disable_dock_appbar(dock_win);
    }
    DOCK_APPBAR_REGISTERED.store(false, Ordering::Relaxed);
    let _ = set_taskbar_visibility(true, true);
    crate::services::reconcile_main_appbar(app);
}

#[tauri::command]
pub async fn toggle_dock(app: AppHandle, enable: bool) {
    if enable {
        // Load the saved dock mode; "smart" is the fresh-install default.
        let saved_mode = crate::utils::get_setting_str(&app, "bloom-dock-mode")
            .unwrap_or_else(|| "smart".to_string());
        init_dock(app, saved_mode).await;
    } else {
        disable_dock(&app);
    }
}

#[tauri::command]
pub async fn sync_appbar(app: AppHandle) {
    // Reconcile the notch AppBar against the configured mode so a stale
    // registration cannot survive DPI/power events (issue #109).
    crate::services::reconcile_main_appbar(&app);
    if let Some(dock_win) = app.get_webview_window("dock") {
        // Skip dock re-registration if dock is disabled in settings.
        if dock_enabled() && DOCK_APPBAR_REGISTERED.load(Ordering::Relaxed) {
            register_dock_appbar(dock_win);
        } else {
            if let Ok(hwnd) = dock_win.hwnd() {
                re_assert_topmost(hwnd);
            }
        }
    }
    sync_overlays(&app);
}

#[tauri::command]
pub async fn change_dock_mode(app: AppHandle, mode: String) {
    // A disabled dock keeps the new mode in settings (init_dock applies it on
    // re-enable) but must not be shown or replace the native taskbar now.
    if !dock_enabled() {
        return;
    }
    if let Some(dock_win) = app.get_webview_window("dock") {
        if mode == "fixed" {
            register_dock_appbar(dock_win.clone());
        } else {
            let _ = dock_win.show();
            if let Ok(hwnd) = dock_win.hwnd() {
                let hwnd_val = hwnd.0 as isize;
                tauri::async_runtime::spawn_blocking(move || {
                    unregister_appbar_native(HWND(hwnd_val as *mut _));
                });
                DOCK_APPBAR_REGISTERED.store(false, Ordering::Relaxed);

                // Retry primary_monitor() — can fail on autostart before shell initializes
                let dock_clone = dock_win.clone();
                tauri::async_runtime::spawn(async move {
                    for attempt in 0..10 {
                        // Never fall back to a hardcoded pixel height.
                        // Extract HWND as isize before any await (raw pointer is not Send).
                        let hwnd_val = dock_clone.hwnd().map(|h| h.0 as isize).unwrap_or(0);
                        let ph = dock_clone
                            .outer_size()
                            .map(|s| s.height as i32)
                            .unwrap_or(0);
                        let monitor_info = crate::services::get_target_monitor(dock_clone.app_handle(), "bloom-dock-display").map(|m| {
                            let s = m.size();
                            let p = m.position();
                            (
                                tauri::PhysicalSize::new(s.width, s.height),
                                tauri::PhysicalPosition::new(p.x, p.y),
                            )
                        });

                        if hwnd_val != 0 {
                            if let Some((m_size, m_pos)) = monitor_info {
                                if ph <= 10 {
                                    if attempt < 9 {
                                        tokio::time::sleep(tokio::time::Duration::from_millis(300))
                                            .await;
                                    }
                                    continue;
                                }
                                let final_y = m_pos.y + m_size.height as i32 - ph;
                                let positioned = unsafe {
                                    use windows::Win32::Foundation::HWND;
                                    use windows::Win32::UI::WindowsAndMessaging::{
                                        GetWindowRect, SetWindowPos, SWP_FRAMECHANGED,
                                        SWP_NOACTIVATE, SWP_NOZORDER,
                                    };
                                    let hwnd = HWND(hwnd_val as *mut _);
                                    let moved = SetWindowPos(
                                        hwnd,
                                        None,
                                        m_pos.x,
                                        final_y,
                                        m_size.width as i32,
                                        ph,
                                        SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
                                    )
                                    .is_ok();
                                    let mut rect = windows::Win32::Foundation::RECT::default();
                                    moved
                                        && GetWindowRect(hwnd, &mut rect).is_ok()
                                        && rect.left == m_pos.x
                                        && rect.top == final_y
                                        && rect.right - rect.left == m_size.width as i32
                                        && rect.bottom - rect.top == ph
                                };
                                if !positioned {
                                    tokio::time::sleep(tokio::time::Duration::from_millis(300))
                                        .await;
                                    continue;
                                }
                                if let Ok(hwnd) = dock_clone.hwnd() {
                                    re_assert_topmost(hwnd);
                                }
                                if dock_enabled()
                                    && dock_clone.show().is_ok()
                                    && dock_clone.is_visible().unwrap_or(false)
                                    && set_taskbar_visibility(false, false)
                                {
                                    NATIVE_TASKBAR_HIDDEN.store(true, Ordering::Relaxed);
                                }
                                break;
                            }
                        }
                        if attempt < 9 {
                            tokio::time::sleep(tokio::time::Duration::from_millis(300)).await;
                        }
                    }
                });
            }
        }

        // Ensure always on top and native taskbar stays hidden
        if let Ok(hwnd) = dock_win.hwnd() {
            re_assert_topmost(hwnd);
        }
        // Sync the current overlap state immediately to the frontend
        let current = CURRENT_DOCK_OVERLAP.load(Ordering::Relaxed);
        if current != -1 {
            let _ = app.emit("dock-overlap", current == 1);
        }
        let _ = app.emit(
            "dock-maximized",
            CURRENT_FOREGROUND_MAXIMIZED.load(Ordering::Relaxed),
        );

        // Double sync after a short delay to catch any layout changes
        let dock_clone = dock_win.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
            if DOCK_APPBAR_REGISTERED.load(Ordering::Relaxed) {
                register_dock_appbar(dock_clone);
            }
        });
    }
}

#[tauri::command]
pub async fn change_notch_mode(app: AppHandle, _mode: String) {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.show();
        crate::services::apply_main_appbar_mode(&app, false);

        let main_clone = main_win.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;
            if !MAIN_APPBAR_REGISTERED.load(Ordering::Relaxed) {
                if let Ok(hwnd) = main_clone.hwnd() {
                    re_assert_topmost(hwnd);
                }
            }
        });
        // Reposition window to span the full target monitor so CSS justify-content:center works
        if let Some(monitor) = crate::services::get_target_monitor(&app, "bloom-notch-display") {
            let m_pos = monitor.position();
            let m_size = monitor.size();
            let scale = monitor.scale_factor();
            let bloom_scale = crate::utils::get_bloom_scale(&app);
            let target_height = (420.0 * bloom_scale * scale) as u32;
            let _ = main_win.set_position(tauri::PhysicalPosition::new(m_pos.x, m_pos.y));
            let _ = main_win.set_size(tauri::PhysicalSize::new(m_size.width, target_height));
        }

        let current = CURRENT_NOTCH_OVERLAP.load(Ordering::Relaxed);
        if current != -1 {
            let _ = app.emit("notch-overlap", current == 1);
        }
    }
}

fn get_uwp_launch_cmd(exe_path: &str) -> Option<String> {
    // A packaged app can only be started through its AppUserModelID, and the
    // application part after `!` is whatever the package declares ("Claude",
    // not always "App"). Look the real one up; guess `!App` only if that fails.
    if let Some(family) = package_family_from_windows_apps_path(exe_path) {
        unsafe {
            let _ = windows::Win32::System::Com::CoInitializeEx(
                None,
                windows::Win32::System::Com::COINIT_MULTITHREADED,
            );
        }
        if let Some(aumid) = find_aumid_by_family(&family) {
            return Some(format!("shell:AppsFolder\\{aumid}"));
        }
    }

    let path = std::path::Path::new(exe_path);
    let mut is_windows_apps = false;
    let mut package_folder = String::new();

    for component in path.components() {
        if let std::path::Component::Normal(s) = component {
            let s_str = s.to_string_lossy();
            if is_windows_apps {
                package_folder = s_str.to_string();
                break;
            }
            if s_str.eq_ignore_ascii_case("WindowsApps") {
                is_windows_apps = true;
            }
        }
    }

    if !package_folder.is_empty() {
        // package_folder format: PackageName_Version_Architecture__PublisherId
        // We want: PackageName_PublisherId!App
        if let Some(publisher_idx) = package_folder.rfind("__") {
            let publisher_id = &package_folder[publisher_idx + 2..];
            if let Some(first_underscore) = package_folder.find('_') {
                let package_name = &package_folder[..first_underscore];
                return Some(format!(
                    "shell:AppsFolder\\{}_{}!App",
                    package_name, publisher_id
                ));
            }
        }
    }
    None
}

/// Duplicate-event guard. Kept well below the double-click interval so a
/// double-click still toggles twice.
const START_TOGGLE_DEBOUNCE_MS: i64 = 80;
/// Hold time for the Windows key so the shell registers a deliberate tap.
/// A zero-length tap is dropped by the shell and never opens Start.
const START_WIN_KEY_HOLD_MS: u64 = 40;

fn send_key_tap(vk: windows::Win32::UI::Input::KeyboardAndMouse::VIRTUAL_KEY, hold_ms: u64) {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, KEYBDINPUT, KEYEVENTF_KEYUP,
    };
    let down = [INPUT {
        r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: 0,
                dwFlags: Default::default(),
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }];
    let up = [INPUT {
        r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: 0,
                dwFlags: KEYEVENTF_KEYUP,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }];
    unsafe {
        SendInput(&down, std::mem::size_of::<INPUT>() as i32);
        if hold_ms > 0 {
            std::thread::sleep(std::time::Duration::from_millis(hold_ms));
        }
        SendInput(&up, std::mem::size_of::<INPUT>() as i32);
    }
}

/// True while the native Start menu owns the foreground window.
/// Depending on the Windows build it is hosted by StartMenuExperienceHost
/// (older) or SearchHost (Windows 11 24H2+), so match both. The dock is
/// WS_EX_NOACTIVATE, so clicking it never steals focus from an open menu.
fn is_start_menu_open() -> bool {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};

    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return false;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(fg, Some(&mut pid));
        if pid == 0 {
            return false;
        }
        if let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut buf = [0u16; 260];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                process,
                PROCESS_NAME_WIN32,
                windows::core::PWSTR(buf.as_mut_ptr()),
                &mut len,
            );
            let _ = CloseHandle(process);
            if ok.is_ok() {
                let path = String::from_utf16_lossy(&buf[..len as usize]);
                let file = path.rsplit('\\').next().unwrap_or("").to_lowercase();
                return file == "startmenuexperiencehost.exe" || file == "searchhost.exe";
            }
        }
        false
    }
}

/// Toggle the native Start menu. Checks whether the menu currently owns the
/// foreground window instead of blindly tapping Win: rapid Win taps are ignored
/// by the shell while the menu animates, which made a second click replay the
/// open animation. When the menu is open it is dismissed with Escape, which is
/// deterministic. The tiny debounce only coalesces duplicate events; it must
/// stay well below the double-click interval so a double-click still closes.
fn toggle_start_menu() {
    let now = get_now_ms();
    if now - LAST_START_TOGGLE_MS.load(Ordering::Relaxed) < START_TOGGLE_DEBOUNCE_MS {
        return;
    }
    LAST_START_TOGGLE_MS.store(now, Ordering::Relaxed);

    tauri::async_runtime::spawn_blocking(move || {
        use windows::Win32::UI::Input::KeyboardAndMouse::{VK_ESCAPE, VK_LWIN};
        if is_start_menu_open() {
            send_key_tap(VK_ESCAPE, 0);
        } else {
            send_key_tap(VK_LWIN, START_WIN_KEY_HOLD_MS);
        }
    });
}

#[tauri::command]
pub async fn open_app(app: AppHandle, app_name: String) {
    if app_name == "start" {
        toggle_start_menu();
        return;
    }

    if is_bloom_launch_target(&app_name, &app.config().identifier) {
        open_settings_window(app);
        return;
    }

    tauri::async_runtime::spawn_blocking(move || launch_path(&app_name));
}

fn is_bloom_launch_target(target: &str, identifier: &str) -> bool {
    target == "bloom-settings"
        || target.eq_ignore_ascii_case(identifier)
        || std::path::Path::new(target)
            .file_name()
            .is_some_and(|name| name.to_string_lossy().eq_ignore_ascii_case("bloom.exe"))
}

/// Launches another instance of an app instead of focusing an existing window.
/// Running browser PWAs are relaunched through their Start Menu shortcut so the
/// new window belongs to the web app rather than the bare browser.
#[tauri::command]
pub async fn launch_new_instance(
    app_path: String,
    app_name: Option<String>,
    profile_id: Option<String>,
) {
    tauri::async_runtime::spawn_blocking(move || {
        if app_path == "start" {
            return;
        }
        if let Some(prof_id) = profile_id {
            if is_browser_host_process(&app_path) {
                let arg = format!("--profile-directory=\"{}\"", prof_id);
                launch_path_with_args(&app_path, Some(&arg));
                return;
            }
        }
        let target = pwa_launch_target(&app_path, app_name.as_deref()).unwrap_or(app_path);
        launch_path(&target);
    });
}

/// Finds the Start Menu shortcut of an installed PWA that matches a running
/// browser-host window: same web app title, hosted by the same browser.
fn pwa_launch_target(path: &str, name: Option<&str>) -> Option<String> {
    let name = name?.trim();
    if name.is_empty() || !is_browser_host_process(path) {
        return None;
    }
    let host_exe = std::path::Path::new(path)
        .file_name()?
        .to_str()?
        .to_lowercase();
    let apps = INSTALLED_APPS_CACHE.get()?.lock().ok()?;
    apps.iter()
        .find(|app| is_pwa_shortcut_for(app, name, &host_exe))
        .map(|app| app.path.clone())
}

fn is_pwa_shortcut_for(app: &AppInfo, name: &str, host_exe: &str) -> bool {
    if !app.name.trim().eq_ignore_ascii_case(name.trim()) {
        return false;
    }
    let Some(ref exe) = app.executable else {
        return is_aumid_path(&app.path) && crate::commands::is_browser_pwa_aumid(&app.path);
    };
    let exe_lower = exe.to_lowercase();
    let host_lower = host_exe.to_lowercase();
    exe_lower == host_lower
        || (host_lower.contains("chrome") && exe_lower.contains("chrome"))
        || (host_lower.contains("edge") && exe_lower.contains("edge"))
        || (host_lower.contains("brave") && exe_lower.contains("brave"))
}

/// Opens a file path, shortcut, or shell application id through the shell.
fn launch_path(path: &str) {
    launch_path_with_args(path, None);
}

fn launch_path_with_args(path: &str, args: Option<&str>) {
    unsafe {
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let wide_open: Vec<u16> = "open".encode_utf16().chain(std::iter::once(0)).collect();

        // Shortcuts and shell app ids must be launched through the shell itself so
        // that arguments (Chrome/Edge PWAs) and package identities (Store apps) survive.
        let shell_target = if path.to_lowercase().ends_with(".lnk") {
            Some(path.to_string())
        } else if is_aumid_path(path) {
            let id = path.trim().trim_start_matches("shell:AppsFolder\\");
            Some(format!("shell:AppsFolder\\{}", id))
        } else {
            None
        };

        if let Some(target) = shell_target {
            let wide_target: Vec<u16> = target.encode_utf16().chain(std::iter::once(0)).collect();
            let wide_args: Option<Vec<u16>> = args.map(|a| a.encode_utf16().chain(std::iter::once(0)).collect());
            let res = ShellExecuteW(
                None,
                windows::core::PCWSTR(wide_open.as_ptr()),
                windows::core::PCWSTR(wide_target.as_ptr()),
                wide_args.as_ref().map_or(windows::core::PCWSTR::null(), |w| windows::core::PCWSTR(w.as_ptr())),
                None,
                SW_SHOWNORMAL,
            );
            if res.0 as usize <= 32 {
                eprintln!("Failed to open {}: error code {}", target, res.0 as usize);
            }
            return;
        }

        if let Some(uwp_cmd) = crate::commands::get_uwp_launch_cmd(path) {
            let wide_cmd: Vec<u16> = uwp_cmd.encode_utf16().chain(std::iter::once(0)).collect();

            let res = ShellExecuteW(
                None,
                windows::core::PCWSTR(wide_open.as_ptr()),
                windows::core::PCWSTR(wide_cmd.as_ptr()),
                None,
                None,
                SW_SHOWNORMAL,
            );

            if res.0 as usize <= 32 {
                eprintln!(
                    "Failed to open UWP app {}: error code {}",
                    uwp_cmd, res.0 as usize
                );
            }
            return;
        }

        use std::path::Path;
        let mut final_path = path.to_string();

        if !Path::new(&final_path).exists() {
            let file_name = Path::new(&final_path)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("")
                .to_lowercase();

            // Handle Discord/Slack style auto-updaters (app-x.x.x folder structure)
            if file_name == "discord.exe"
                || file_name == "slack.exe"
                || file_name == "githubdesktop.exe"
                || file_name == "zentwilight.exe"
            {
                if let Some(parent) = Path::new(&final_path).parent().and_then(|p| p.parent()) {
                    if parent.exists() {
                        if let Ok(entries) = std::fs::read_dir(parent) {
                            let mut app_dirs = Vec::new();
                            for entry in entries.flatten() {
                                let name = entry.file_name().to_string_lossy().to_string();
                                if (name.starts_with("app-") || name.starts_with("current"))
                                    && entry.path().is_dir()
                                {
                                    app_dirs.push(entry.path());
                                }
                            }
                            app_dirs.sort();
                            if let Some(latest) = app_dirs.last() {
                                let exe = latest.join(Path::new(&final_path).file_name().unwrap());
                                if exe.exists() {
                                    final_path = exe.to_string_lossy().to_string();
                                }
                            }
                        }
                    }
                }
            }
        }

        let wide_path: Vec<u16> = final_path
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let wide_open: Vec<u16> = "open".encode_utf16().chain(std::iter::once(0)).collect();
        let wide_args: Option<Vec<u16>> = args.map(|a| a.encode_utf16().chain(std::iter::once(0)).collect());

        let res = ShellExecuteW(
            None,
            windows::core::PCWSTR(wide_open.as_ptr()),
            windows::core::PCWSTR(wide_path.as_ptr()),
            wide_args.as_ref().map_or(windows::core::PCWSTR::null(), |w| windows::core::PCWSTR(w.as_ptr())),
            None,
            SW_SHOWNORMAL,
        );

        if res.0 as usize <= 32 {
            eprintln!(
                "Failed to open app {}: error code {}",
                final_path, res.0 as usize
            );
        }
    }
}

#[tauri::command]
pub async fn get_active_windows() -> Vec<AppInfo> {
    tauri::async_runtime::spawn_blocking(move || {
        use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
        // COM is required while enumerating: each window's AppUserModelID is read
        // through the shell property store.
        let com_initialized = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() };

        let mut apps: Vec<AppInfo> = Vec::new();
        unsafe {
            let _ = EnumWindows(
                Some(enum_windows_proc),
                LPARAM(&mut apps as *mut Vec<AppInfo> as isize),
            );
        }

        let mut grouped: HashMap<String, AppInfo> = HashMap::new();
        let mut group_order: Vec<String> = Vec::new();

        let separate_profiles = crate::utils::separate_browser_profiles_enabled();

        for app in apps {
            let path = app.path.to_lowercase();
            let name = app.name.to_lowercase();

            // For host processes (Edge, Chrome, Brave, ApplicationFrameHost), use path + name
            // so that different PWAs/UWP apps are separate dock items.
            let key = if path.contains("msedge.exe")
                || path.contains("chrome.exe")
                || path.contains("brave.exe")
                || path.contains("applicationframehost.exe")
            {
                if separate_profiles {
                    if let Some(ref prof_id) = app.profile_id {
                        format!("{}:{}:{}", path, name, prof_id.to_lowercase())
                    } else if let Some(ref prof) = app.profile_name {
                        format!("{}:{}:{}", path, name, prof.to_lowercase())
                    } else {
                        format!("{}:{}", path, name)
                    }
                } else {
                    format!("{}:{}", path, name)
                }
            } else if let Some(ref exe) = app.executable {
                format!("{}:{}", path, exe.to_lowercase())
            } else {
                path.clone()
            };

            let win_title = app
                .all_hwnds
                .as_ref()
                .and_then(|h| h.first())
                .map(|(_, t)| t.clone())
                .unwrap_or_else(|| app.name.clone());

            if let Some(existing) = grouped.get_mut(&key) {
                if let Some(ref mut hwnds) = existing.all_hwnds {
                    hwnds.push((app.hwnd.unwrap_or(0), win_title));
                } else {
                    let first_title = existing
                        .all_hwnds
                        .as_ref()
                        .and_then(|h| h.first())
                        .map(|(_, t)| t.clone())
                        .unwrap_or_else(|| existing.name.clone());
                    existing.all_hwnds = Some(vec![
                        (existing.hwnd.unwrap_or(0), first_title),
                        (app.hwnd.unwrap_or(0), win_title),
                    ]);
                }
                if separate_profiles {
                    if existing.profile_icon.is_none() && app.profile_icon.is_some() {
                        existing.profile_icon = app.profile_icon;
                    }
                    if existing.profile_name.is_none() && app.profile_name.is_some() {
                        existing.profile_name = app.profile_name;
                    }
                    if existing.profile_id.is_none() && app.profile_id.is_some() {
                        existing.profile_id = app.profile_id;
                    }
                }
            } else {
                let mut new_app = app.clone();
                new_app.all_hwnds = Some(vec![(app.hwnd.unwrap_or(0), win_title)]);
                if !separate_profiles {
                    new_app.profile_icon = None;
                    new_app.profile_name = None;
                    new_app.profile_id = None;
                }
                grouped.insert(key.clone(), new_app);
                group_order.push(key);
            }
        }

        let focus_guard = if let Some(map) = crate::state::FOCUS_TIMESTAMPS.get() {
            map.lock().ok()
        } else {
            None
        };

        let mut result_apps: Vec<AppInfo> = group_order
            .into_iter()
            .filter_map(|k| grouped.remove(&k))
            .collect();

        for app in &mut result_apps {
            if let Some(ref mut hwnds) = app.all_hwnds {
                hwnds.sort_by(|a, b| {
                    let ts_a = focus_guard
                        .as_ref()
                        .and_then(|g| g.get(&a.0))
                        .copied()
                        .unwrap_or(0);
                    let ts_b = focus_guard
                        .as_ref()
                        .and_then(|g| g.get(&b.0))
                        .copied()
                        .unwrap_or(0);
                    ts_b.cmp(&ts_a)
                });
            }
        }

        if com_initialized {
            unsafe {
                CoUninitialize();
            }
        }

        result_apps
    })
    .await
    .unwrap_or_default()
}

/// The window outside Bloom that most recently became the foreground window.
fn last_focused_window() -> Option<HWND> {
    let map = crate::state::FOCUS_TIMESTAMPS.get()?.lock().ok()?;
    let (&last, _) = map.iter().max_by_key(|(_, &at)| at)?;
    let last = HWND(last as *mut _);
    unsafe { windows::Win32::UI::WindowsAndMessaging::IsWindow(Some(last)) }
        .as_bool()
        .then_some(last)
}

#[tauri::command]
pub async fn focus_window(app: AppHandle, hwnd: isize) -> bool {
    let dock = app
        .get_webview_window("dock")
        .and_then(|window| window.hwnd().ok())
        .map(|dock| dock.0 as isize);
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{
            BringWindowToTop, FlashWindow, GetAncestor, GetForegroundWindow, IsIconic, IsWindow,
            IsWindowVisible, SetForegroundWindow, ShowWindow, GA_ROOTOWNER, SW_MINIMIZE,
            SW_RESTORE, SW_SHOW,
        };
        let hwnd = HWND(hwnd as *mut _);
        if !IsWindow(Some(hwnd)).as_bool() {
            return false;
        }

        // A second click toggles only this exact foreground window. Another
        // window from the same process (or a recently focused target) is not
        // grounds to minimize it. A popup or dialog the window owns (a WinUI
        // flyout, a Save dialog) counts as the window itself, as on the taskbar.
        let mut foreground = GetForegroundWindow();
        // Clicking the dock can make it the foreground window for a moment.
        // The window in front is then the one focused last before the click.
        if dock == Some(foreground.0 as isize) {
            if let Some(last) = last_focused_window() {
                foreground = last;
            }
        }
        if (foreground == hwnd || GetAncestor(foreground, GA_ROOTOWNER) == hwnd)
            && IsWindowVisible(hwnd).as_bool()
            && !IsIconic(hwnd).as_bool()
        {
            let _ = ShowWindow(hwnd, SW_MINIMIZE);
            return IsIconic(hwnd).as_bool();
        }

        if !IsWindowVisible(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_SHOW);
        }
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        }

        if SetForegroundWindow(hwnd).as_bool() && GetForegroundWindow() == hwnd {
            return true;
        }
        // Foreground activation is restricted by Windows. Uncover the window,
        // retry once, then request attention instead of silently claiming focus.
        let _ = BringWindowToTop(hwnd);
        if GetForegroundWindow() == hwnd
            || (SetForegroundWindow(hwnd).as_bool() && GetForegroundWindow() == hwnd)
        {
            return true;
        }
        let _ = FlashWindow(hwnd, true);
        false
    })
    .await
    .unwrap_or(false)
}

/// Brings one window of a multi-window dock item forward, like the taskbar's
/// Win+number / Ctrl+click. `hwnds` comes most-recently-focused first: with
/// none of them in front, that one is activated; with one in front, the next
/// window in a stable order is, so repeated clicks visit every window instead
/// of flipping between the two most recent.
#[tauri::command]
pub async fn focus_app_windows(hwnds: Vec<isize>) {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{
            GetForegroundWindow, IsIconic, IsWindowVisible, SetForegroundWindow, ShowWindow,
            SW_RESTORE, SW_SHOW,
        };
        let Some(&most_recent) = hwnds.first() else {
            return;
        };
        let foreground = GetForegroundWindow().0 as isize;
        let mut ring = hwnds.clone();
        ring.sort_unstable();
        let target = match ring.iter().position(|&h| h == foreground) {
            Some(i) => ring[(i + 1) % ring.len()],
            None => most_recent,
        };

        let hwnd = HWND(target as *mut _);
        if !IsWindowVisible(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_SHOW);
        }
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        }
        let _ = SetForegroundWindow(hwnd);
    })
    .await
    .unwrap_or_default();
}

static PEEK_REQUEST_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static PEEK_EXEC_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

pub fn unpeek_window_sync(app: &AppHandle, source: Option<&str>) {
    let seq = PEEK_REQUEST_SEQ.fetch_add(1, Ordering::SeqCst) + 1;
    let _guard = PEEK_EXEC_LOCK.lock().unwrap();
    if PEEK_REQUEST_SEQ.load(Ordering::SeqCst) != seq {
        return;
    }
    let dock_isize = app
        .get_webview_window("dock")
        .and_then(|window| window.hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);
    let overlay_isize = app
        .get_webview_window("overlay")
        .and_then(|window| window.hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);

    unsafe {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
        use windows::core::{w, PCSTR, BOOL, HRESULT};

        let Ok(hmod) = LoadLibraryW(w!("dwmapi.dll")) else {
            return;
        };

        type FnDwmpActivateLivePreview = unsafe extern "system" fn(
            peek_on: BOOL,
            h_peek_window: HWND,
            h_topmost_window: HWND,
            peek_type: u32,
            extra_param: usize,
        ) -> HRESULT;

        let dock_hwnd = HWND(dock_isize as *mut _);
        let overlay_hwnd = HWND(overlay_isize as *mut _);
        let is_alttab = crate::state::ALT_TAB_ACTIVE.load(Ordering::Relaxed);
        let top_hwnd = match source {
            Some("dock") => {
                if !dock_hwnd.0.is_null() {
                    dock_hwnd
                } else {
                    overlay_hwnd
                }
            }
            Some("overlay") | Some("alttab") => {
                if !overlay_hwnd.0.is_null() {
                    overlay_hwnd
                } else {
                    dock_hwnd
                }
            }
            _ => {
                if is_alttab && !overlay_hwnd.0.is_null() {
                    overlay_hwnd
                } else if !dock_hwnd.0.is_null() {
                    dock_hwnd
                } else {
                    overlay_hwnd
                }
            }
        };

        if let Some(proc) = GetProcAddress(hmod, PCSTR(113 as *const u8)) {
            let func: FnDwmpActivateLivePreview = std::mem::transmute(proc);
            let _ = func(BOOL::from(false), HWND(std::ptr::null_mut()), top_hwnd, 3, 0);
        }
    }
}

#[tauri::command]
pub async fn peek_window(app: AppHandle, hwnd: isize, source: Option<String>) {
    let seq = PEEK_REQUEST_SEQ.fetch_add(1, Ordering::SeqCst) + 1;
    let dock_isize = app
        .get_webview_window("dock")
        .and_then(|window| window.hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);
    let overlay_isize = app
        .get_webview_window("overlay")
        .and_then(|window| window.hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);

    tauri::async_runtime::spawn_blocking(move || unsafe {
        let _guard = PEEK_EXEC_LOCK.lock().unwrap();
        if PEEK_REQUEST_SEQ.load(Ordering::SeqCst) != seq {
            return;
        }
        use windows::Win32::Foundation::HWND;
        use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
        use windows::core::{w, PCSTR, BOOL, HRESULT};

        let dock_hwnd = HWND(dock_isize as *mut _);
        let overlay_hwnd = HWND(overlay_isize as *mut _);
        let target_hwnd = HWND(hwnd as *mut _);
        if !windows::Win32::UI::WindowsAndMessaging::IsWindow(Some(target_hwnd)).as_bool() {
            return;
        }

        let Ok(hmod) = LoadLibraryW(w!("dwmapi.dll")) else {
            return;
        };

        type FnDwmpActivateLivePreview = unsafe extern "system" fn(
            peek_on: BOOL,
            h_peek_window: HWND,
            h_topmost_window: HWND,
            peek_type: u32,
            extra_param: usize,
        ) -> HRESULT;

        let is_alttab = crate::state::ALT_TAB_ACTIVE.load(Ordering::Relaxed);
        let top_hwnd = match source.as_deref() {
            Some("dock") => {
                if !dock_hwnd.0.is_null() {
                    dock_hwnd
                } else {
                    overlay_hwnd
                }
            }
            Some("overlay") | Some("alttab") => {
                if !overlay_hwnd.0.is_null() {
                    overlay_hwnd
                } else {
                    dock_hwnd
                }
            }
            _ => {
                if is_alttab && !overlay_hwnd.0.is_null() {
                    overlay_hwnd
                } else if !dock_hwnd.0.is_null() {
                    dock_hwnd
                } else {
                    overlay_hwnd
                }
            }
        };

        if !top_hwnd.0.is_null() {
            crate::utils::re_assert_topmost(top_hwnd);
        }

        if let Some(proc) = GetProcAddress(hmod, PCSTR(113 as *const u8)) {
            let func: FnDwmpActivateLivePreview = std::mem::transmute(proc);
            let _ = func(BOOL::from(true), target_hwnd, top_hwnd, 3, 0);
            if !top_hwnd.0.is_null() {
                crate::utils::re_assert_topmost(top_hwnd);
            }
        }
    })
    .await
    .unwrap_or_default();
}

#[tauri::command]
pub async fn unpeek_window(app: AppHandle, source: Option<String>) {
    let seq = PEEK_REQUEST_SEQ.fetch_add(1, Ordering::SeqCst) + 1;
    let dock_isize = app
        .get_webview_window("dock")
        .and_then(|window| window.hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);
    let overlay_isize = app
        .get_webview_window("overlay")
        .and_then(|window| window.hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);

    tauri::async_runtime::spawn_blocking(move || unsafe {
        let _guard = PEEK_EXEC_LOCK.lock().unwrap();
        if PEEK_REQUEST_SEQ.load(Ordering::SeqCst) != seq {
            return;
        }
        use windows::Win32::Foundation::HWND;
        use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
        use windows::core::{w, PCSTR, BOOL, HRESULT};

        let Ok(hmod) = LoadLibraryW(w!("dwmapi.dll")) else {
            return;
        };

        type FnDwmpActivateLivePreview = unsafe extern "system" fn(
            peek_on: BOOL,
            h_peek_window: HWND,
            h_topmost_window: HWND,
            peek_type: u32,
            extra_param: usize,
        ) -> HRESULT;

        let dock_hwnd = HWND(dock_isize as *mut _);
        let overlay_hwnd = HWND(overlay_isize as *mut _);
        let is_alttab = crate::state::ALT_TAB_ACTIVE.load(Ordering::Relaxed);
        let top_hwnd = match source.as_deref() {
            Some("dock") => {
                if !dock_hwnd.0.is_null() {
                    dock_hwnd
                } else {
                    overlay_hwnd
                }
            }
            Some("overlay") | Some("alttab") => {
                if !overlay_hwnd.0.is_null() {
                    overlay_hwnd
                } else {
                    dock_hwnd
                }
            }
            _ => {
                if is_alttab && !overlay_hwnd.0.is_null() {
                    overlay_hwnd
                } else if !dock_hwnd.0.is_null() {
                    dock_hwnd
                } else {
                    overlay_hwnd
                }
            }
        };

        if let Some(proc) = GetProcAddress(hmod, PCSTR(113 as *const u8)) {
            let func: FnDwmpActivateLivePreview = std::mem::transmute(proc);
            let _ = func(BOOL::from(false), HWND(std::ptr::null_mut()), top_hwnd, 3, 0);
        }
    })
    .await
    .unwrap_or_default();
}

fn get_cache_key(path: &str, name: Option<&str>) -> String {
    let path_lc = path.to_lowercase();
    let name_lc = name.map(|n| n.to_lowercase()).unwrap_or_default();
    if path_lc.contains("msedge.exe")
        || path_lc.contains("chrome.exe")
        || path_lc.contains("brave.exe")
        || path_lc.contains("applicationframehost.exe")
    {
        format!("{}:{}", path, name_lc)
    } else {
        path.to_string()
    }
}

fn get_custom_icons_dir(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?
        .join("custom_icons");
    let _ = std::fs::create_dir_all(&dir);
    Ok(dir)
}

fn sanitize_filename(key: &str) -> String {
    key.replace(
        |c: char| {
            c == ':'
                || c == '\\'
                || c == '/'
                || c == '*'
                || c == '?'
                || c == '"'
                || c == '<'
                || c == '>'
                || c == '|'
        },
        "_",
    )
}

/// Reads a `--flag=value` style argument from a command line, honoring quotes.
fn extract_arg(args: &str, key: &str) -> Option<String> {
    let idx = args.find(key)?;
    let rest = &args[idx + key.len()..];
    let value = if let Some(stripped) = rest.strip_prefix('"') {
        stripped.split('"').next().unwrap_or("")
    } else {
        rest.split_whitespace().next().unwrap_or("")
    };
    let value = value.trim().trim_matches('"');
    if value.is_empty() {
        None
    } else {
        Some(value.to_string())
    }
}

/// True for shell application ids (`PackageFamily!App`, `Company.Product`, ...)
/// that are not real file system paths.
pub fn is_aumid_path(path: &str) -> bool {
    let p = path.trim().trim_matches('"');
    if p.is_empty() || p.len() < 3 {
        return false;
    }
    if p.to_lowercase().starts_with("shell:appsfolder\\") {
        return true;
    }
    if p.contains('\\') || p.contains('/') || p.contains(':') {
        return false;
    }
    if p.to_lowercase().ends_with(".exe") {
        return false;
    }
    if std::path::Path::new(p).exists() {
        return false;
    }
    true
}

fn is_browser_host_process(path: &str) -> bool {
    let p = path.to_lowercase();
    p.contains("msedge.exe")
        || p.contains("chrome.exe")
        || p.contains("brave.exe")
        || p.contains("vivaldi.exe")
        || p.contains("firefox.exe")
        || p.contains("chrome_proxy.exe")
        || p.contains("msedge_proxy.exe")
}

/// Resolves the icon of a shell application id (Store/UWP/packaged PWA) through
/// `shell:AppsFolder`. `SHGetFileInfoW` cannot handle these; `IShellItemImageFactory` can.
fn icon_from_aumid(aumid: &str) -> Option<String> {
    unsafe {
        use windows::Win32::Foundation::SIZE;
        use windows::Win32::UI::Shell::{
            IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF, SIIGBF_BIGGERSIZEOK,
            SIIGBF_ICONONLY,
        };

        let id = aumid.trim().trim_start_matches("shell:AppsFolder\\");
        if id.is_empty() {
            return None;
        }

        let parsing_name = format!("shell:AppsFolder\\{}", id);
        let wide: Vec<u16> = parsing_name
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let factory: IShellItemImageFactory =
            SHCreateItemFromParsingName(windows::core::PCWSTR(wide.as_ptr()), None).ok()?;

        let size = SIZE { cx: 256, cy: 256 };
        let hbitmap = factory
            .GetImage(size, SIIGBF(SIIGBF_ICONONLY.0 | SIIGBF_BIGGERSIZEOK.0))
            .or_else(|_| factory.GetImage(size, SIIGBF_BIGGERSIZEOK))
            .ok()?;
        if hbitmap.0.is_null() {
            return None;
        }

        let result = crate::utils::hbitmap_to_base64(hbitmap);
        let _ = windows::Win32::Graphics::Gdi::DeleteObject(hbitmap.into());
        result
    }
}

/// Derives the package family name (`Name_PublisherId`) from a WindowsApps exe path.
/// Package folders look like `Name_Version_Architecture__PublisherId`.
fn package_family_from_windows_apps_path(path: &str) -> Option<String> {
    let lower = path.to_lowercase();
    let idx = lower.find("\\windowsapps\\")?;
    let rest = &path[idx + "\\windowsapps\\".len()..];
    let folder = rest.split(['\\', '/']).next()?;
    let (before_publisher, publisher) = folder.rsplit_once("__")?;
    let name = before_publisher.split('_').next()?;
    if name.is_empty() || publisher.is_empty() {
        return None;
    }
    Some(format!("{}_{}", name, publisher))
}

/// Finds the exact AppUserModelID of an installed app from its package family name
/// by enumerating `shell:AppsFolder` (the `!App` suffix is not guaranteed).
fn find_aumid_by_family(family: &str) -> Option<String> {
    use windows::Win32::System::Com::CoTaskMemFree;
    use windows::Win32::UI::Shell::{
        FOLDERID_AppsFolder, IEnumIDList, ILCombine, ILFree, IShellFolder, SHGetDesktopFolder,
        SHGetKnownFolderIDList, SHGetNameFromIDList, SHCONTF_FOLDERS, SHCONTF_NONFOLDERS,
        SIGDN_DESKTOPABSOLUTEPARSING,
    };

    unsafe {
        let pidl_apps = SHGetKnownFolderIDList(&FOLDERID_AppsFolder, 0, None).ok()?;
        let result = (|| -> Option<String> {
            let desktop = SHGetDesktopFolder().ok()?;
            let apps_folder: IShellFolder = desktop.BindToObject(pidl_apps, None).ok()?;
            let mut enum_id: Option<IEnumIDList> = None;
            if apps_folder
                .EnumObjects(
                    HWND(std::ptr::null_mut()),
                    (SHCONTF_FOLDERS.0 | SHCONTF_NONFOLDERS.0) as u32,
                    &mut enum_id,
                )
                .is_err()
            {
                return None;
            }
            let enum_id = enum_id?;

            let prefix = format!("{}!", family);
            let mut pidl_buf: [*mut windows::Win32::UI::Shell::Common::ITEMIDLIST; 1] =
                [std::ptr::null_mut()];
            let mut fetched = 0;
            while enum_id.Next(&mut pidl_buf, Some(&mut fetched)).is_ok() && fetched > 0 {
                let pidl_item = pidl_buf[0];
                pidl_buf[0] = std::ptr::null_mut();
                if pidl_item.is_null() {
                    continue;
                }

                let absolute_pidl =
                    ILCombine(Some(pidl_apps as *const _), Some(pidl_item as *const _));
                if absolute_pidl.is_null() {
                    CoTaskMemFree(Some(pidl_item as *const _));
                    continue;
                }

                let mut found = None;
                if let Ok(p_ptr) = SHGetNameFromIDList(absolute_pidl, SIGDN_DESKTOPABSOLUTEPARSING)
                {
                    let s = String::from_utf16_lossy(windows::core::PCWSTR(p_ptr.0).as_wide());
                    CoTaskMemFree(Some(p_ptr.0 as *const _));
                    if s.starts_with(&prefix) {
                        found = Some(s);
                    }
                }
                ILFree(Some(absolute_pidl as *const _));
                CoTaskMemFree(Some(pidl_item as *const _));
                if found.is_some() {
                    return found;
                }
            }
            None
        })();
        CoTaskMemFree(Some(pidl_apps as *const _));
        result
    }
}

/// Icon for executables that live inside an MSIX package (`\WindowsApps\...`).
/// Those exes carry no app icon; the package manifest logo is the real icon.
fn packaged_exe_icon(path: &str) -> Option<String> {
    let family = package_family_from_windows_apps_path(path)?;
    let aumid = find_aumid_by_family(&family)?;
    icon_from_aumid(&aumid)
}

/// Command line of a process, via WMI. Used to identify PWAs hosted inside browser processes.
fn process_command_line(pid: u32) -> Option<String> {
    use serde::Deserialize;
    #[derive(Deserialize)]
    #[serde(rename_all = "PascalCase")]
    struct Win32Process {
        command_line: Option<String>,
    }

    let com = wmi::COMLibrary::new().ok()?;
    let connection = wmi::WMIConnection::new(com).ok()?;
    let results: Vec<Win32Process> = connection
        .raw_query(format!(
            "SELECT CommandLine FROM Win32_Process WHERE ProcessId = {}",
            pid
        ))
        .ok()?;
    results.into_iter().next().and_then(|p| p.command_line)
}

fn pwa_icon_from_command_line(process_path: &str, command_line: &str) -> Option<String> {
    // Store PWAs launched by Edge carry their package identity inline.
    if let Some(aumid) = extract_arg(command_line, "--ip-aumid=") {
        if let Some(icon) = icon_from_aumid(&aumid) {
            return Some(icon);
        }
    }
    // Chrome/Edge/Brave "installed app" windows carry the web app id.
    if command_line.contains("--app-id=") {
        if let Some(icon_path) = find_browser_pwa_icon(process_path, command_line) {
            if let Some(icon) = crate::utils::image_file_to_base64(&icon_path) {
                return Some(icon);
            }
        }
    }
    None
}

/// Browser web app ids are 32 characters from the range a-p.
pub(crate) fn browser_web_app_id_from_aumid(id: &str) -> Option<String> {
    let is_web_app_id = |s: &str| s.len() == 32 && s.bytes().all(|b| (b'a'..=b'p').contains(&b));
    if let Some(segment) = id.rsplit('.').next() {
        if is_web_app_id(segment) {
            return Some(segment.to_string());
        }
    }
    if let Some(idx) = id.find("_crx_") {
        if let Some(segment) = id[idx + 5..].split('.').next() {
            if is_web_app_id(segment) {
                return Some(segment.to_string());
            }
        }
    }
    None
}

/// True when a window AppUserModelID belongs to a browser-hosted app (installed
/// PWA or Store PWA) instead of the browser itself. Regular Chromium windows
/// carry only the browser id ("Chrome", "MSEdge", "Brave", ...), while PWA
/// windows carry a web app id or a package AUMID. Browser-generated ids are not
/// always the canonical 32-character form (Brave uses `Brave._crx_<id>` with a
/// shortened id), so the `_crx_` marker is checked directly.
pub(crate) fn is_browser_pwa_aumid(id: &str) -> bool {
    id.contains('!') || id.contains("_crx_") || browser_web_app_id_from_aumid(id).is_some()
}

unsafe fn pwa_icon_for_window(hwnd: HWND, process_path: &str) -> Option<String> {
    // The window's own AppUserModelID is the most reliable identity: it is always
    // present, unlike the process command line (Edge reuses its browser process).
    match crate::utils::get_window_app_user_model_id(hwnd) {
        Some(id) if id.contains('!') => {
            if let Some(icon) = icon_from_aumid(&id) {
                return Some(icon);
            }
        }
        Some(id) if is_browser_pwa_aumid(&id) => {
            // PWA window. The canonical app id is in the AUMID when available,
            // otherwise it must come from the command line. That is safe here
            // because this window is known to be a PWA and the profile lookup
            // requires the `--app-id=` form of the executable's arguments.
            let mut pid = 0u32;
            windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 {
                return None;
            }
            if let Some(app_id) = browser_web_app_id_from_aumid(&id) {
                if let Some(icon_path) =
                    find_browser_pwa_icon(process_path, &format!("--app-id={}", app_id))
                {
                    if let Some(icon) = crate::utils::image_file_to_base64(&icon_path) {
                        return Some(icon);
                    }
                }
            }
            if let Some(command_line) = process_command_line(pid) {
                if let Some(icon) = pwa_icon_from_command_line(process_path, &command_line) {
                    return Some(icon);
                }
            }
            return None;
        }
        // A regular browser window ("Chrome", "MSEdge", "Brave", ...). Chromium can
        // host PWA windows in the same process as the browser, so the process
        // command line may advertise an `--app-id` that does not belong to this
        // window. Do not consult it; let the caller fall back to the window icon.
        Some(_) => return None,
        None => {}
    }
    // Fall back to the process command line for hosts that don't stamp the window.
    let mut pid = 0u32;
    windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId(hwnd, Some(&mut pid));
    if pid == 0 {
        return None;
    }
    let command_line = process_command_line(pid)?;
    pwa_icon_from_command_line(process_path, &command_line)
}

/// Finds the icon Chromium stores for an installed web app in the browser profile.
///
/// Current layout: `<profile>/Web Applications/Manifest Resources/<app-id>/Icons/*.png`.
/// Older Chrome builds used `Web Applications/<app-id>` / `_crx_<app-id>` with an `icon_256.png`.
fn find_browser_pwa_icon(executable_path: &str, args: &str) -> Option<String> {
    let app_id = extract_arg(args, "--app-id=")?;
    let local = std::env::var("LOCALAPPDATA").ok()?;

    let chrome_base = format!("{}\\Google\\Chrome\\User Data", local);
    let edge_base = format!("{}\\Microsoft\\Edge\\User Data", local);
    let brave_base = format!("{}\\BraveSoftware\\Brave-Browser\\User Data", local);
    let vivaldi_base = format!("{}\\Vivaldi\\User Data", local);
    let browser_path = executable_path.to_lowercase();
    let bases = if browser_path.contains("msedge") {
        vec![edge_base, chrome_base]
    } else if browser_path.contains("brave") {
        vec![brave_base, chrome_base]
    } else if browser_path.contains("vivaldi") {
        vec![vivaldi_base, chrome_base]
    } else {
        vec![chrome_base, edge_base]
    };

    let profile =
        extract_arg(args, "--profile-directory=").unwrap_or_else(|| "Default".to_string());

    for base in bases {
        if !std::path::Path::new(&base).is_dir() {
            continue;
        }

        let mut profiles = vec![profile.clone()];
        if let Ok(entries) = std::fs::read_dir(&base) {
            for entry in entries.flatten() {
                if entry.path().is_dir() {
                    let name = entry.file_name().to_string_lossy().to_string();
                    if !profiles.iter().any(|p| p.eq_ignore_ascii_case(&name)) {
                        profiles.push(name);
                    }
                }
            }
        }

        for prof in profiles {
            let web_apps = std::path::Path::new(&base)
                .join(&prof)
                .join("Web Applications");
            if !web_apps.is_dir() {
                continue;
            }

            let candidates = [
                web_apps.join("Manifest Resources").join(&app_id),
                web_apps.join(&app_id),
                web_apps.join(format!("_crx_{}", app_id)),
            ];
            for dir in candidates {
                if let Some(icon) = find_largest_image_in_dir(&dir) {
                    return Some(icon);
                }
            }
        }
    }
    None
}

fn find_largest_image_in_dir(dir: &std::path::Path) -> Option<String> {
    if !dir.is_dir() {
        return None;
    }
    let mut best: Option<(u64, String)> = None;
    collect_images(dir, 0, &mut best);
    best.map(|(_, path)| path)
}

fn collect_images(dir: &std::path::Path, depth: u32, best: &mut Option<(u64, String)>) {
    if depth > 3 {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_images(&path, depth + 1, best);
            continue;
        }
        let Some(ext) = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_lowercase())
        else {
            continue;
        };
        if !matches!(
            ext.as_str(),
            "png" | "ico" | "jpg" | "jpeg" | "bmp" | "webp"
        ) {
            continue;
        }
        let score = image_size_score(&path);
        let is_better = match best.as_ref() {
            Some((best_score, _)) => score > *best_score,
            None => true,
        };
        if is_better {
            *best = Some((score, path.to_string_lossy().to_string()));
        }
    }
}

/// Scores an icon file by the pixel dimensions encoded in its name (e.g. `256.png`, `192x192.png`).
fn image_size_score(path: &std::path::Path) -> u64 {
    let name = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mut score: u64 = 0;
    for token in name.split(|c: char| !c.is_ascii_digit() && c != 'x') {
        if token.is_empty() {
            continue;
        }
        if let Some(idx) = token.find('x') {
            let (w, h) = token.split_at(idx);
            let h = &h[1..];
            if let (Ok(w), Ok(h)) = (w.parse::<u64>(), h.parse::<u64>()) {
                score = score.max(w * h);
            }
        } else if let Ok(n) = token.parse::<u64>() {
            score = score.max(n * n);
        }
    }
    score
}

static LAST_ICON_SAVE_REQUEST: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);

pub fn schedule_icon_cache_save(app: AppHandle) {
    let now = crate::utils::get_now_ms();
    LAST_ICON_SAVE_REQUEST.store(now, Ordering::Relaxed);

    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(tokio::time::Duration::from_millis(1000)).await;
        let last = LAST_ICON_SAVE_REQUEST.load(Ordering::Relaxed);
        if now == last || crate::utils::get_now_ms() - last >= 950 {
            if let Ok(dir) = app.path().app_config_dir() {
                let cache_path = dir.join("icons_cache.json");
                if let Some(c) = crate::state::ICON_CACHE.get() {
                    let snapshot = if let Ok(lock) = c.lock() {
                        serde_json::to_string(&*lock).unwrap_or_default()
                    } else {
                        String::new()
                    };
                    if !snapshot.is_empty() {
                        let _ = tauri::async_runtime::spawn_blocking(move || {
                            let _ = std::fs::write(&cache_path, snapshot);
                        })
                        .await;
                    }
                }
            }
        }
    });
}

#[tauri::command]
pub async fn get_app_icon(
    app: AppHandle,
    path: String,
    name: Option<String>,
    hwnd: Option<isize>,
) -> Result<Option<String>, String> {
    let cache_dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    let cache_path = cache_dir.join("icons_cache.json");
    let cache_key = get_cache_key(&path, name.as_deref());

    // Strategy 0: Check for custom icon first
    let custom_icons_dir = cache_dir.join("custom_icons");
    let custom_file = custom_icons_dir.join(format!("{}.png", sanitize_filename(&cache_key)));
    if custom_file.exists() {
        if let Ok(data) = std::fs::read(&custom_file) {
            use base64::Engine;
            let b64 = base64::engine::general_purpose::STANDARD.encode(&data);
            return Ok(Some(format!("data:image/png;base64,{}", b64)));
        }
    }

    let cache = ICON_CACHE.get_or_init(|| {
        let mut map = std::collections::HashMap::new();
        if let Ok(content) = std::fs::read_to_string(&cache_path) {
            if let Ok(existing) =
                serde_json::from_str::<std::collections::HashMap<String, String>>(&content)
            {
                map = existing;
            }
        }
        std::sync::Mutex::new(map)
    });

    // Strategy 1: Check persistent in-memory cache
    if let Ok(c) = cache.lock() {
        if let Some(icon) = c.get(&cache_key) {
            let is_host_pwa = is_browser_host_process(&path)
                && name.as_deref().is_some_and(|n| {
                    let n_trim = n.trim();
                    !n_trim.is_empty()
                        && !n_trim.eq_ignore_ascii_case("google chrome")
                        && !n_trim.eq_ignore_ascii_case("chrome")
                        && !n_trim.eq_ignore_ascii_case("microsoft edge")
                        && !n_trim.eq_ignore_ascii_case("edge")
                        && !n_trim.eq_ignore_ascii_case("brave")
                });
            let browser_icon = c.get(&path);
            let is_polluted = is_host_pwa && browser_icon.is_some() && browser_icon == Some(icon);
            if !is_polluted {
                return Ok(Some(icon.clone()));
            }
        }
    }

    // Bare executable names (default pins such as "notepad.exe") are resolved first,
    // so a Store-package resolution can use the package logo instead of a System32 stub.
    let mut path = path;
    if !path.contains('\\') && !path.contains('/') {
        if let Some(resolved) = resolve_executable_path(&path) {
            path = resolved;
        }
    }

    // Strategy 2: Shell-resolved app icons (Store/UWP/PWA packages) and executables
    // inside an MSIX package. Neither has a usable icon on disk; the shell resolves
    // the package logo through `shell:AppsFolder`.
    let aumid_opt = if is_aumid_path(&path) {
        Some(
            path.trim()
                .trim_start_matches("shell:AppsFolder\\")
                .to_string(),
        )
    } else {
        None
    };
    let packaged_exe = path.to_lowercase().contains("\\windowsapps\\");
    if aumid_opt.is_some() || packaged_exe {
        let path_owned = path.clone();
        let result = tauri::async_runtime::spawn_blocking(move || {
            let _ = unsafe {
                windows::Win32::System::Com::CoInitializeEx(
                    None,
                    windows::Win32::System::Com::COINIT_MULTITHREADED,
                )
            };
            let icon = match aumid_opt {
                Some(ref aumid) => {
                    let mut icon = icon_from_aumid(aumid);
                    if icon.is_none() && is_browser_pwa_aumid(aumid) {
                        if let Some(app_id) = browser_web_app_id_from_aumid(aumid) {
                            if let Some(icon_path) =
                                find_browser_pwa_icon("chrome.exe", &format!("--app-id={}", app_id))
                            {
                                icon = crate::utils::image_file_to_base64(&icon_path);
                            }
                        }
                    }
                    icon
                }
                None => packaged_exe_icon(&path_owned),
            };
            unsafe {
                windows::Win32::System::Com::CoUninitialize();
            }
            icon
        })
        .await
        .unwrap_or(None);

        if let Some(base64) = result {
            if let Ok(mut c) = cache.lock() {
                c.insert(cache_key.clone(), base64.clone());
            }
            schedule_icon_cache_save(app);
            return Ok(Some(base64));
        }
    }

    // Strategy 3: Extract icon from live window HWND
    if let Some(h) = hwnd {
        let path_owned = path.clone();
        let result = tauri::async_runtime::spawn_blocking(move || unsafe {
            use windows::Win32::System::Com::{
                CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED,
            };
            use windows::Win32::UI::WindowsAndMessaging::{
                GetClassLongPtrW, SendMessageTimeoutW, GCLP_HICON, ICON_BIG, SMTO_ABORTIFHUNG,
                WM_GETICON,
            };

            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

            // Browser-hosted PWAs (Store apps, installed web apps) only expose the
            // browser icon on the window itself; resolve the app identity from the
            // window's AppUserModelID (or the process command line as fallback).
            if is_browser_host_process(&path_owned) {
                if let Some(icon) = pwa_icon_for_window(HWND(h as *mut _), &path_owned) {
                    CoUninitialize();
                    return Some(icon);
                }
            }

            let h_hwnd = HWND(h as *mut _);

            let mut h_icon = windows::Win32::UI::WindowsAndMessaging::HICON(GetClassLongPtrW(
                h_hwnd, GCLP_HICON,
            )
                as *mut _);
            if h_icon.is_invalid() {
                h_icon = windows::Win32::UI::WindowsAndMessaging::HICON(GetClassLongPtrW(
                    h_hwnd,
                    windows::Win32::UI::WindowsAndMessaging::GCL_HICON,
                )
                    as *mut _);
            }

            if h_icon.is_invalid() {
                let mut res = 0usize;
                let _ = SendMessageTimeoutW(
                    h_hwnd,
                    WM_GETICON,
                    windows::Win32::Foundation::WPARAM(ICON_BIG as usize),
                    windows::Win32::Foundation::LPARAM(0),
                    SMTO_ABORTIFHUNG,
                    250,
                    Some(&mut res),
                );
                if res != 0 {
                    h_icon = windows::Win32::UI::WindowsAndMessaging::HICON(res as *mut _);
                }
            }

            let res = if !h_icon.is_invalid() {
                icon_to_base64(h_icon)
            } else {
                None
            };

            CoUninitialize();
            res
        })
        .await
        .unwrap_or(None);

        if let Some(base64) = result {
            if let Ok(mut c) = cache.lock() {
                c.insert(cache_key.clone(), base64.clone());
            }
            schedule_icon_cache_save(app);
            return Ok(Some(base64));
        }
    }

    // Strategy 4: Extract icon from file path
    let path_clone = path.clone();
    let ck_clone = cache_key.clone();
    let file_icon = tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
        use windows::Win32::UI::Shell::{SHGetFileInfoW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON};
        use windows::Win32::UI::WindowsAndMessaging::DestroyIcon;

        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let result = {
            let ((actual_path, args), is_lnk) = if path_clone.to_lowercase().ends_with(".lnk") {
                (
                    resolve_shortcut(&path_clone).unwrap_or((path_clone.clone(), String::new())),
                    true,
                )
            } else {
                ((path_clone.clone(), String::new()), false)
            };

            // A shortcut can carry its own icon file (Firefox web apps, user edits).
            let mut icon_data = if is_lnk {
                get_shortcut_icon_location(&path_clone).and_then(|p| image_file_to_base64(&p))
            } else {
                None
            };

            // Chrome/Edge/Brave installed web apps keep the site icon in the browser profile.
            if icon_data.is_none() {
                if let Some(pwa_icon_path) = find_browser_pwa_icon(&actual_path, &args) {
                    icon_data = image_file_to_base64(&pwa_icon_path);
                }
            }

            // Fallback for browser hosts with a PWA name: check installed PWA shortcuts
            if icon_data.is_none() && is_browser_host_process(&actual_path) {
                if let Some(ref name_str) = name {
                    let name_trim = name_str.trim();
                    if !name_trim.is_empty()
                        && !name_trim.eq_ignore_ascii_case("google chrome")
                        && !name_trim.eq_ignore_ascii_case("chrome")
                        && !name_trim.eq_ignore_ascii_case("microsoft edge")
                        && !name_trim.eq_ignore_ascii_case("edge")
                        && !name_trim.eq_ignore_ascii_case("brave")
                    {
                        if let Some(target) = pwa_launch_target(&actual_path, Some(name_trim)) {
                            if let Some(icon_path) = get_shortcut_icon_location(&target) {
                                icon_data = image_file_to_base64(&icon_path);
                            }
                            if icon_data.is_none() {
                                if let Some((target_exe, target_args)) = resolve_shortcut(&target) {
                                    if let Some(pwa_icon_path) =
                                        find_browser_pwa_icon(&target_exe, &target_args)
                                    {
                                        icon_data = image_file_to_base64(&pwa_icon_path);
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // UWP shortcuts launch `explorer.exe shell:AppsFolder\<AUMID>`.
            if icon_data.is_none() {
                if let Some(aumid) = extract_arg(&args, "shell:AppsFolder\\") {
                    icon_data = icon_from_aumid(&aumid);
                }
            }

            if icon_data.is_none() {
                let mut shfi: SHFILEINFOW = std::mem::zeroed();
                let path_u16: Vec<u16> = actual_path
                    .encode_utf16()
                    .chain(std::iter::once(0))
                    .collect();
                let res = SHGetFileInfoW(
                    windows::core::PCWSTR(path_u16.as_ptr()),
                    Default::default(),
                    Some(&mut shfi),
                    std::mem::size_of::<SHFILEINFOW>() as u32,
                    SHGFI_ICON | SHGFI_LARGEICON,
                );

                if res != 0 && !shfi.hIcon.is_invalid() {
                    icon_data = icon_to_base64(shfi.hIcon);
                    let _ = DestroyIcon(shfi.hIcon);
                }
            }

            if let Some(ref base64) = icon_data {
                if let Ok(mut lock) = ICON_CACHE.get().unwrap().lock() {
                    lock.insert(ck_clone, base64.clone());
                }
            }
            icon_data
        };
        CoUninitialize();
        result
    })
    .await
    .map_err(|e| e.to_string())?;

    if file_icon.is_some() {
        schedule_icon_cache_save(app);
    }
    Ok(file_icon)
}

#[tauri::command]
pub fn save_pinned_apps(app: AppHandle, apps: Vec<AppInfo>) -> Result<(), String> {
    let path = app
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?
        .join("pinned_apps.json");
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let _guard = PINNED_FILE_LOCK.lock().map_err(|e| e.to_string())?;
    if path.exists() {
        let old = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
        serde_json::from_str::<Vec<AppInfo>>(&old)
            .map_err(|e| format!("Pinned apps file is invalid; refusing to overwrite it: {e}"))?;
    }
    let content = serde_json::to_string(&apps).map_err(|e| e.to_string())?;
    crate::utils::atomic_write_file(&path, content.as_bytes())?;
    Ok(())
}

/// Apps pinned while running were saved under their executable's name
/// ("WhatsApp.Root", "localsend_app"). Gives those their Start menu name, once
/// the installed-apps scan has results: the dock loads its pins again when the
/// scan emits `installed-apps-updated`, then saves the corrected list. Names
/// that differ from the file name are kept as they are.
fn refresh_pinned_names(mut apps: Vec<AppInfo>) -> Vec<AppInfo> {
    for app in &mut apps {
        if is_browser_host_process(&app.path) {
            let n = app.name.trim();
            if !n.is_empty()
                && !n.eq_ignore_ascii_case("google chrome")
                && !n.eq_ignore_ascii_case("chrome")
                && !n.eq_ignore_ascii_case("microsoft edge")
                && !n.eq_ignore_ascii_case("edge")
                && !n.eq_ignore_ascii_case("brave")
            {
                if let Some(target) = pwa_launch_target(&app.path, Some(n)) {
                    app.path = target;
                    app.executable = None;
                }
            }
        }

        let stem = std::path::Path::new(&app.path)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or_default();
        if stem.is_empty() || !app.name.eq_ignore_ascii_case(stem) {
            continue;
        }
        if let Some(name) = installed_app_name(&app.path) {
            app.name = name;
        }
    }
    apps
}

#[tauri::command]
pub async fn load_pinned_apps(app: AppHandle) -> Vec<AppInfo> {
    let path = app
        .path()
        .app_config_dir()
        .unwrap_or_default()
        .join("pinned_apps.json");
    if let Ok(content) = std::fs::read_to_string(path) {
        if let Ok(apps) = serde_json::from_str::<Vec<AppInfo>>(&content) {
            return tauri::async_runtime::spawn_blocking(move || refresh_pinned_names(apps))
                .await
                .unwrap_or_default();
        }
    }
    vec![
        AppInfo {
            name: "File Explorer".into(),
            path: "C:\\Windows\\explorer.exe".into(),
            icon: None,
            is_running: false,
            hwnd: None,
            executable: Some("explorer.exe".into()),
            all_hwnds: None,
            ..Default::default()
        },
        AppInfo {
            name: "Microsoft Edge".into(),
            path: "msedge".into(),
            icon: None,
            is_running: false,
            hwnd: None,
            executable: Some("msedge.exe".into()),
            all_hwnds: None,
            ..Default::default()
        },
        AppInfo {
            name: "Notepad".into(),
            path: "notepad.exe".into(),
            icon: None,
            is_running: false,
            hwnd: None,
            executable: Some("notepad.exe".into()),
            all_hwnds: None,
            ..Default::default()
        },
        AppInfo {
            name: "Settings".into(),
            path: "bloom-settings".into(),
            icon: None,
            is_running: false,
            hwnd: None,
            executable: None,
            all_hwnds: None,
            ..Default::default()
        },
    ]
}

#[tauri::command]
pub async fn clear_icon_cache(app: AppHandle) -> Result<(), String> {
    let cache_dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    let cache_path = cache_dir.join("icons_cache.json");
    let _ = std::fs::remove_file(&cache_path);
    if let Some(c) = ICON_CACHE.get() {
        if let Ok(mut lock) = c.lock() {
            lock.clear();
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn set_custom_icon(
    app: AppHandle,
    cache_key: String,
    icon_data: String,
) -> Result<String, String> {
    use base64::Engine;
    use image::GenericImageView;

    // Validate and decode the base64 data URI
    let b64_str = if icon_data.starts_with("data:") {
        icon_data.split(',').nth(1).ok_or("Invalid data URI")?
    } else {
        &icon_data
    };

    let raw_bytes = base64::engine::general_purpose::STANDARD
        .decode(b64_str)
        .map_err(|e| format!("Invalid base64: {}", e))?;

    // Decode image to validate and get dimensions
    let img = image::load_from_memory(&raw_bytes).map_err(|e| format!("Invalid image: {}", e))?;

    let (w, h) = img.dimensions();
    if w < 16 || h < 16 {
        return Err("Icon must be at least 16x16 pixels".into());
    }

    // Resize to fit within 256x256 preserving aspect ratio, then center on transparent canvas
    let target = 256u32;
    let final_img = if w > target || h > target {
        let scaled = img.resize(target, target, image::imageops::FilterType::Lanczos3);
        let (sw, sh) = scaled.dimensions();
        let mut canvas = image::RgbaImage::new(target, target);
        let ox = (target - sw) / 2;
        let oy = (target - sh) / 2;
        image::imageops::overlay(&mut canvas, &scaled, ox as i64, oy as i64);
        image::DynamicImage::ImageRgba8(canvas)
    } else {
        img
    };

    // Encode to PNG bytes
    let mut png_bytes: Vec<u8> = Vec::new();
    final_img
        .write_to(
            &mut std::io::Cursor::new(&mut png_bytes),
            image::ImageFormat::Png,
        )
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    // Save to custom_icons directory
    let icons_dir = get_custom_icons_dir(&app)?;
    let filename = format!("{}.png", sanitize_filename(&cache_key));
    let file_path = icons_dir.join(&filename);
    std::fs::write(&file_path, &png_bytes).map_err(|e| e.to_string())?;

    // Update manifest mapping sanitized filename -> original cache key
    let manifest_path = icons_dir.join("custom_icons.json");
    let mut manifest: std::collections::HashMap<String, String> =
        if let Ok(content) = std::fs::read_to_string(&manifest_path) {
            serde_json::from_str(&content).unwrap_or_default()
        } else {
            std::collections::HashMap::new()
        };
    manifest.insert(sanitize_filename(&cache_key), cache_key);
    let _ = std::fs::write(
        &manifest_path,
        serde_json::to_string(&manifest).unwrap_or_default(),
    );

    // Return the data URI for immediate use
    let b64 = base64::engine::general_purpose::STANDARD.encode(&png_bytes);
    Ok(format!("data:image/png;base64,{}", b64))
}

#[tauri::command]
pub async fn remove_custom_icon(
    app: AppHandle,
    path: String,
    name: Option<String>,
) -> Result<(), String> {
    let cache_key = get_cache_key(&path, name.as_deref());
    let icons_dir = get_custom_icons_dir(&app)?;
    let sanitized = sanitize_filename(&cache_key);
    let filename = format!("{}.png", sanitized);
    let file_path = icons_dir.join(&filename);
    if file_path.exists() {
        std::fs::remove_file(&file_path).map_err(|e| e.to_string())?;
    }
    // Remove from manifest
    let manifest_path = icons_dir.join("custom_icons.json");
    if let Ok(content) = std::fs::read_to_string(&manifest_path) {
        if let Ok(mut manifest) =
            serde_json::from_str::<std::collections::HashMap<String, String>>(&content)
        {
            manifest.remove(&sanitized);
            let _ = std::fs::write(
                &manifest_path,
                serde_json::to_string(&manifest).unwrap_or_default(),
            );
        }
    }
    // Also remove from persistent cache so the original icon is re-fetched
    if let Some(c) = ICON_CACHE.get() {
        if let Ok(mut lock) = c.lock() {
            lock.remove(&cache_key);
        }
    }
    schedule_icon_cache_save(app);
    Ok(())
}

#[tauri::command]
pub async fn get_custom_icons(app: AppHandle) -> Result<HashMap<String, String>, String> {
    let icons_dir = get_custom_icons_dir(&app)?;
    let manifest_path = icons_dir.join("custom_icons.json");
    let manifest: std::collections::HashMap<String, String> =
        if let Ok(content) = std::fs::read_to_string(&manifest_path) {
            serde_json::from_str(&content).unwrap_or_default()
        } else {
            std::collections::HashMap::new()
        };
    let mut result = HashMap::new();
    if let Ok(entries) = std::fs::read_dir(&icons_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("png") {
                if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                    // Use original cache key from manifest, fallback to sanitized stem
                    let key = manifest
                        .get(stem)
                        .cloned()
                        .unwrap_or_else(|| stem.to_string());
                    if let Ok(data) = std::fs::read(&path) {
                        use base64::Engine;
                        let b64 = base64::engine::general_purpose::STANDARD.encode(&data);
                        result.insert(key, format!("data:image/png;base64,{}", b64));
                    }
                }
            }
        }
    }
    Ok(result)
}

#[tauri::command]
pub async fn get_installed_apps() -> Vec<AppInfo> {
    let cache = INSTALLED_APPS_CACHE.get_or_init(|| std::sync::Mutex::new(Vec::new()));
    let is_empty = if let Ok(lock) = cache.lock() {
        lock.is_empty()
    } else {
        true
    };
    if is_empty && !IS_SCANNING.load(Ordering::Relaxed) {
        crate::services::trigger_app_scan();
    }
    let start = std::time::Instant::now();
    while IS_SCANNING.load(Ordering::Relaxed) && start.elapsed() < std::time::Duration::from_secs(5)
    {
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
    if let Ok(cache_lock) = cache.lock() {
        cache_lock.clone()
    } else {
        Vec::new()
    }
}

#[tauri::command]
pub fn hide_native_osd() {
    unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{
            FindWindowA, IsWindowVisible, ShowWindow, SW_HIDE,
        };
        let class1 = windows::core::PCSTR(c"NativeHWNDHost".as_ptr() as *const u8);
        if let Ok(hwnd) = FindWindowA(class1, windows::core::PCSTR::null()) {
            if IsWindowVisible(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_HIDE);
            }
        }
    }
}

#[tauri::command]
pub fn open_settings_window(app: AppHandle) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        if let Ok(hwnd) = win.hwnd() {
            unsafe {
                use windows::Win32::UI::WindowsAndMessaging::{
                    SetForegroundWindow, ShowWindow, SW_RESTORE, SW_SHOW,
                };
                let _ = ShowWindow(hwnd, SW_SHOW);
                let _ = ShowWindow(hwnd, SW_RESTORE);
                let _ = SetForegroundWindow(hwnd);
            }
        }
        return;
    }

    let app_clone = app.clone();
    let _ = app.run_on_main_thread(move || {
        let builder = tauri::WebviewWindowBuilder::new(
            &app_clone,
            "settings",
            tauri::WebviewUrl::App("settings.html".into()),
        )
        .title("Settings")
        .inner_size(620.0, 480.0)
        .decorations(false)
        .transparent(true)
        .resizable(true)
        .maximizable(false)
        .minimizable(false)
        .always_on_top(false)
        .skip_taskbar(false)
        .shadow(true)
        .center();

        if let Ok(win) = builder.build() {
            #[cfg(target_os = "windows")]
            {
                let _ = window_vibrancy::apply_mica(&win, None);
            }
            let _ = win.show();
            let _ = win.set_focus();
        }
    });
}

#[tauri::command]
pub fn close_settings_window(app: AppHandle) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.hide();
        tauri::async_runtime::spawn(async {
            tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
            crate::utils::trim_app_working_set();
        });
    }
}

#[tauri::command]
pub fn hide_overlay(app: AppHandle) {
    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.hide();
        crate::services::clear_thumbnail_cache();
        tauri::async_runtime::spawn(async {
            tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
            crate::utils::trim_app_working_set();
        });
    }
}

#[tauri::command]
pub fn set_splash_fullscreen(app: AppHandle, fullscreen: bool) {
    crate::state::OVERLAY_IN_SPLASH.store(fullscreen, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window("overlay") {
        if fullscreen {
            let _ = win.hide();
            if let Some(monitor) = crate::services::get_target_monitor(&app, "bloom-overlay-display") {
                let size = monitor.size();
                let pos = monitor.position();
                let _ = win.set_position(tauri::PhysicalPosition::new(pos.x, pos.y));
                let _ = win.set_size(tauri::PhysicalSize::new(size.width, size.height));
            }
            let _ = win.show();
        } else {
            let _ = win.hide();
            crate::services::sync_overlays(&app);
        }
    }
}

#[tauri::command]
pub fn sync_overlay_position(app: AppHandle) {
    crate::services::sync_overlays(&app);
}

#[tauri::command]
pub fn open_wifi_settings() {
    unsafe {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::Shell::ShellExecuteA;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let _ = ShellExecuteA(
            Some(HWND(std::ptr::null_mut())),
            windows::core::PCSTR(c"open".as_ptr() as *const u8),
            windows::core::PCSTR(c"ms-availablenetworks:".as_ptr() as *const u8),
            windows::core::PCSTR::null(),
            windows::core::PCSTR::null(),
            SW_SHOWNORMAL,
        );
    }
}

#[tauri::command]
pub fn open_sound_settings() {
    unsafe {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::Shell::ShellExecuteA;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let _ = ShellExecuteA(
            Some(HWND(std::ptr::null_mut())),
            windows::core::PCSTR(c"open".as_ptr() as *const u8),
            windows::core::PCSTR(c"ms-settings:sound".as_ptr() as *const u8),
            windows::core::PCSTR::null(),
            windows::core::PCSTR::null(),
            SW_SHOWNORMAL,
        );
    }
}

#[tauri::command]
pub fn open_notification_center() {
    unsafe {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::Shell::ShellExecuteA;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let _ = ShellExecuteA(
            Some(HWND(std::ptr::null_mut())),
            windows::core::PCSTR(c"open".as_ptr() as *const u8),
            windows::core::PCSTR(c"ms-actioncenter:".as_ptr() as *const u8),
            windows::core::PCSTR::null(),
            windows::core::PCSTR::null(),
            SW_SHOWNORMAL,
        );
    }
}

#[tauri::command]
pub async fn open_quick_settings() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_LWIN,
        };

        let press = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up { KEYEVENTF_KEYUP } else { Default::default() },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };

        let a_key = VIRTUAL_KEY(0x41); // 'A' key for Win+A Quick Settings
        let inputs = [
            press(VK_LWIN, false),
            press(a_key, false),
            press(a_key, true),
            press(VK_LWIN, true),
        ];

        SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}


#[tauri::command]
pub fn open_system_tray() {
    // The native taskbar is already available when the dock is disabled.
    if !dock_enabled() {
        return;
    }
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use std::sync::atomic::Ordering;
        use windows::core::PCSTR;
        use windows::Win32::UI::WindowsAndMessaging::{
            FindWindowA, GetWindowLongA, IsWindowVisible, SetLayeredWindowAttributes,
            SetWindowLongA, ShowWindow, GWL_EXSTYLE, LWA_ALPHA, SW_SHOW, WS_EX_LAYERED,
            WS_EX_TRANSPARENT,
        };

        if !dock_enabled() {
            return;
        }

        let tray_class = PCSTR(c"Shell_TrayWnd".as_ptr() as *const u8);
        let hwnd = FindWindowA(tray_class, windows::core::PCSTR::null()).unwrap_or_default();
        if hwnd.0.is_null() {
            return;
        }

        let currently_hidden = crate::state::NATIVE_TASKBAR_HIDDEN.load(Ordering::Relaxed);
        if currently_hidden {
            // 1. Make the taskbar completely invisible and click-through
            let exstyle = GetWindowLongA(hwnd, GWL_EXSTYLE);
            let _ = SetWindowLongA(
                hwnd,
                GWL_EXSTYLE,
                exstyle | WS_EX_LAYERED.0 as i32 | WS_EX_TRANSPARENT.0 as i32,
            );
            let _ = SetLayeredWindowAttributes(
                hwnd,
                windows::Win32::Foundation::COLORREF(0),
                0,
                LWA_ALPHA,
            );

            // 2. Show the taskbar window WITHOUT calling ABM_SETSTATE (prevents work-area
            //    recalculation which would displace the notch/dock appbars).
            use crate::utils::ORIGINAL_TRAY_RECT;
            use windows::Win32::UI::WindowsAndMessaging::{
                SetWindowPos, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER,
            };
            if let Ok(guard) = ORIGINAL_TRAY_RECT.lock() {
                if let Some(rect) = *guard {
                    let _ = SetWindowPos(
                        hwnd,
                        None,
                        rect.left,
                        rect.top,
                        0,
                        0,
                        SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
                    );
                }
            }
            let _ = ShowWindow(hwnd, SW_SHOW);
            crate::state::NATIVE_TASKBAR_HIDDEN.store(false, Ordering::Relaxed);

            // Give Windows a moment to realize the taskbar is "there"
            std::thread::sleep(std::time::Duration::from_millis(50));

            // 3. Send the Win+B and Space macro to open the tray chevron
            use windows::Win32::UI::Input::KeyboardAndMouse::{
                SendInput, INPUT, INPUT_0, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_LWIN,
                VK_SPACE,
            };
            let b_key = VIRTUAL_KEY(0x42); // 'B' key

            let inputs = [
                // Win+B
                INPUT {
                    r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: VK_LWIN,
                            wScan: 0,
                            dwFlags: Default::default(),
                            time: 0,
                            dwExtraInfo: 0,
                        },
                    },
                },
                INPUT {
                    r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: b_key,
                            wScan: 0,
                            dwFlags: Default::default(),
                            time: 0,
                            dwExtraInfo: 0,
                        },
                    },
                },
                INPUT {
                    r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: b_key,
                            wScan: 0,
                            dwFlags: KEYEVENTF_KEYUP,
                            time: 0,
                            dwExtraInfo: 0,
                        },
                    },
                },
                INPUT {
                    r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: VK_LWIN,
                            wScan: 0,
                            dwFlags: KEYEVENTF_KEYUP,
                            time: 0,
                            dwExtraInfo: 0,
                        },
                    },
                },
            ];
            SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);

            std::thread::sleep(std::time::Duration::from_millis(150));

            // Space to open the popup
            let space_inputs = [
                INPUT {
                    r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: VK_SPACE,
                            wScan: 0,
                            dwFlags: Default::default(),
                            time: 0,
                            dwExtraInfo: 0,
                        },
                    },
                },
                INPUT {
                    r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: VK_SPACE,
                            wScan: 0,
                            dwFlags: KEYEVENTF_KEYUP,
                            time: 0,
                            dwExtraInfo: 0,
                        },
                    },
                },
            ];
            SendInput(&space_inputs, std::mem::size_of::<INPUT>() as i32);

            // 4. Start monitoring for the tray popup to close
            std::thread::spawn(move || {
                let overflow_class =
                    PCSTR(c"TopLevelWindowForOverflowXamlIsland".as_ptr() as *const u8);
                let win10_overflow_class = PCSTR(c"NotifyIconOverflowWindow".as_ptr() as *const u8);

                // Wait for it to appear
                let mut found = false;
                for _ in 0..50 {
                    let h1 = FindWindowA(overflow_class, PCSTR::null()).unwrap_or_default();
                    let h2 = FindWindowA(win10_overflow_class, PCSTR::null()).unwrap_or_default();
                    if (!h1.0.is_null() && IsWindowVisible(h1).as_bool())
                        || (!h2.0.is_null() && IsWindowVisible(h2).as_bool())
                    {
                        found = true;
                        break;
                    }
                    std::thread::sleep(std::time::Duration::from_millis(100));
                }

                if found {
                    // Wait for it to disappear
                    loop {
                        std::thread::sleep(std::time::Duration::from_millis(200));
                        let h1 = FindWindowA(overflow_class, PCSTR::null()).unwrap_or_default();
                        let h2 =
                            FindWindowA(win10_overflow_class, PCSTR::null()).unwrap_or_default();
                        let visible = (!h1.0.is_null() && IsWindowVisible(h1).as_bool())
                            || (!h2.0.is_null() && IsWindowVisible(h2).as_bool());
                        if !visible {
                            break;
                        }
                    }
                }

                // Once closed, hide the taskbar only if the dock is still enabled.
                if dock_enabled() {
                    let hidden = crate::utils::set_taskbar_visibility(false, false);
                    crate::state::NATIVE_TASKBAR_HIDDEN.store(hidden, Ordering::Relaxed);
                }

                // Ensure overflow island is click-through and off-screen so no ghost input sink lingers
                for class_name in [overflow_class, win10_overflow_class] {
                    let h = FindWindowA(class_name, PCSTR::null()).unwrap_or_default();
                    if !h.0.is_null() {
                        use windows::Win32::UI::WindowsAndMessaging::{
                            SetWindowPos, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER, SW_HIDE,
                        };
                        let ex = GetWindowLongA(h, GWL_EXSTYLE);
                        let _ = SetWindowLongA(
                            h,
                            GWL_EXSTYLE,
                            ex | WS_EX_LAYERED.0 as i32 | WS_EX_TRANSPARENT.0 as i32,
                        );
                        let _ = SetWindowPos(
                            h,
                            None,
                            -10000,
                            -10000,
                            0,
                            0,
                            SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOZORDER,
                        );
                        let _ = ShowWindow(h, SW_HIDE);
                    }
                }

                // Revert transparency
                let tray_class = PCSTR(c"Shell_TrayWnd".as_ptr() as *const u8);
                let hwnd = FindWindowA(tray_class, PCSTR::null()).unwrap_or_default();
                if !hwnd.0.is_null() {
                    let exstyle = GetWindowLongA(hwnd, GWL_EXSTYLE);
                    let _ = SetLayeredWindowAttributes(
                        hwnd,
                        windows::Win32::Foundation::COLORREF(0),
                        255,
                        LWA_ALPHA,
                    );
                    let _ = SetWindowLongA(
                        hwnd,
                        GWL_EXSTYLE,
                        exstyle & !(WS_EX_LAYERED.0 as i32) & !(WS_EX_TRANSPARENT.0 as i32),
                    );
                }
            });
        } else {
            // If already toggled on manually, toggle off
            let hidden = crate::utils::set_taskbar_visibility(false, false);
            crate::state::NATIVE_TASKBAR_HIDDEN.store(hidden, Ordering::Relaxed);

            let exstyle = GetWindowLongA(hwnd, GWL_EXSTYLE);
            let _ = SetLayeredWindowAttributes(
                hwnd,
                windows::Win32::Foundation::COLORREF(0),
                255,
                LWA_ALPHA,
            );
            let _ = SetWindowLongA(
                hwnd,
                GWL_EXSTYLE,
                exstyle & !(WS_EX_LAYERED.0 as i32) & !(WS_EX_TRANSPARENT.0 as i32),
            );
        }
    });
}

#[tauri::command]
pub fn media_play_pause() {
    if let Some(sender) = COMMAND_SENDER.get() {
        let _ = sender.send(crate::types::SystemCommand::MediaPlayPause);
    }
}

#[tauri::command]
pub fn media_next() {
    if let Some(sender) = COMMAND_SENDER.get() {
        let _ = sender.send(crate::types::SystemCommand::MediaNext);
    }
}

#[tauri::command]
pub fn media_previous() {
    if let Some(sender) = COMMAND_SENDER.get() {
        let _ = sender.send(crate::types::SystemCommand::MediaPrevious);
    }
}

#[tauri::command]
pub fn media_seek(position_ms: f64) {
    if let Some(sender) = COMMAND_SENDER.get() {
        let _ = sender.send(crate::types::SystemCommand::MediaSeek(position_ms as i64));
    }
}

#[tauri::command]
pub fn select_media_source(source_id: String) {
    if let Ok(mut lock) = crate::state::SELECTED_MEDIA_SOURCE_ID.lock() {
        *lock = if source_id.is_empty() { None } else { Some(source_id) };
    }
    crate::state::FORCE_MEDIA_UPDATE.store(true, std::sync::atomic::Ordering::Relaxed);
}

#[tauri::command]
pub fn open_media_source_app() {
    unsafe {
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;
        use windows::Win32::Foundation::{HWND, LPARAM};
        use windows::Win32::System::Threading::OpenProcess;
        use windows::Win32::UI::WindowsAndMessaging::{
            EnumWindows, FindWindowW, GetWindowThreadProcessId, IsIconic, IsWindowVisible,
            SetForegroundWindow, ShowWindow, SW_RESTORE,
        };

        let mgr = match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .and_then(|op| op.join())
        {
            Ok(m) => m,
            Err(_) => return,
        };
        let session = match mgr.GetCurrentSession() {
            Ok(s) => s,
            Err(_) => return,
        };
        let app_id = match session.SourceAppUserModelId() {
            Ok(id) => id.to_string(),
            Err(_) => return,
        };
        if app_id.is_empty() {
            return;
        }

        // First try: FindWindow with the AppUserModelId directly (works for UWP)
        let h_app_id = windows::core::HSTRING::from(&app_id);
        if let Ok(hwnd) = FindWindowW(None, windows::core::PCWSTR(h_app_id.as_ptr())) {
            if !hwnd.is_invalid() {
                if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
                    let _ = ShowWindow(hwnd, SW_RESTORE);
                }
                let _ = SetForegroundWindow(hwnd);
                return;
            }
        }

        // Second try: find window by process name extracted from app_id
        let process_name = app_id.split('.').next().unwrap_or(&app_id).to_lowercase();

        struct EnumData {
            process_name: String,
            found_hwnd: Option<HWND>,
        }

        unsafe extern "system" fn enum_callback(hwnd: HWND, lparam: LPARAM) -> windows::core::BOOL {
            let data = &mut *(lparam.0 as *mut EnumData);
            if !IsWindowVisible(hwnd).as_bool() {
                return windows::core::BOOL(1);
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 {
                return windows::core::BOOL(1);
            }

            if let Ok(proc) = OpenProcess(
                windows::Win32::System::Threading::PROCESS_QUERY_LIMITED_INFORMATION,
                false,
                pid,
            ) {
                let mut buf = [0u16; 260];
                let mut size = buf.len() as u32;
                let ok = windows::Win32::System::Threading::QueryFullProcessImageNameW(
                    proc,
                    windows::Win32::System::Threading::PROCESS_NAME_FORMAT(0),
                    windows::core::PWSTR(buf.as_mut_ptr()),
                    &mut size,
                );
                let _ = windows::Win32::Foundation::CloseHandle(proc);
                if ok.is_ok() {
                    let path = String::from_utf16_lossy(&buf[..size as usize]);
                    let file_name = path
                        .rsplit('\\')
                        .next()
                        .unwrap_or("")
                        .to_lowercase()
                        .replace(".exe", "");
                    if file_name == data.process_name {
                        data.found_hwnd = Some(hwnd);
                        return windows::core::BOOL(0);
                    }
                }
            }
            windows::core::BOOL(1)
        }

        let mut data = EnumData {
            process_name,
            found_hwnd: None,
        };
        let callback: unsafe extern "system" fn(HWND, LPARAM) -> windows::core::BOOL =
            enum_callback;
        let _ = EnumWindows(Some(callback), LPARAM(&mut data as *mut EnumData as isize));

        if let Some(hwnd) = data.found_hwnd {
            if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            let _ = SetForegroundWindow(hwnd);
        }
    }
}

#[tauri::command]
pub fn set_volume(volume: f32) {
    if let Some(sender) = COMMAND_SENDER.get() {
        let _ = sender.send(crate::types::SystemCommand::SetVolume(volume));
    }
}

/// Full path of a running process, or `None` when it can't be opened.
pub(crate) unsafe fn process_image_path(pid: u32) -> Option<String> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
    let mut buf = [0u16; 1024];
    let mut size = buf.len() as u32;
    let res = QueryFullProcessImageNameW(
        handle,
        PROCESS_NAME_WIN32,
        windows::core::PWSTR(buf.as_mut_ptr()),
        &mut size,
    );
    let _ = CloseHandle(handle);
    res.ok()?;
    Some(String::from_utf16_lossy(&buf[..size as usize]))
}

/// The name an app goes by in the Start menu, from the installed-apps scan:
/// a packaged app by its AppUserModelID or package family, a desktop app by
/// its executable. Programs often leave their own description unset or set it
/// to an internal name ("WhatsApp.Root", "localsend_app"), so this is the
/// preferred label for running and tray apps. `None` when the scan has no
/// single answer, e.g. a browser executable shared by several web apps.
pub(crate) fn installed_app_name(path_or_aumid: &str) -> Option<String> {
    let apps = INSTALLED_APPS_CACHE.get()?.lock().ok()?;
    let unique = |names: Vec<&str>| -> Option<String> {
        let (first, rest) = names.split_first()?;
        rest.iter()
            .all(|n| n.eq_ignore_ascii_case(first))
            .then(|| first.to_string())
    };

    if path_or_aumid.contains('!') && !path_or_aumid.contains('\\') {
        return apps
            .iter()
            .find(|app| app.path.eq_ignore_ascii_case(path_or_aumid))
            .map(|app| app.name.clone());
    }
    if let Some(family) = package_family_from_windows_apps_path(path_or_aumid) {
        let prefix = format!("{}!", family.to_lowercase());
        if let Some(name) = unique(
            apps.iter()
                .filter(|app| app.path.to_lowercase().starts_with(&prefix))
                .map(|app| app.name.as_str())
                .collect(),
        ) {
            return Some(name);
        }
    }
    let exe = std::path::Path::new(path_or_aumid).file_name()?.to_str()?;
    unique(
        apps.iter()
            .filter(|app| {
                app.executable
                    .as_deref()
                    .is_some_and(|e| e.eq_ignore_ascii_case(exe))
            })
            .map(|app| app.name.as_str())
            .collect(),
    )
}

/// Label for a running or tray app: its Start menu name when known, else the
/// executable's own description, else its file name.
pub(crate) fn app_display_name(exe_path: &str, aumid: Option<&str>) -> String {
    aumid
        .filter(|id| id.contains('!'))
        .and_then(installed_app_name)
        .or_else(|| installed_app_name(exe_path))
        .unwrap_or_else(|| unsafe { friendly_process_name(exe_path) })
}

/// Friendly name for an executable: the shell's `FileDescription` from version
/// info ("Google Chrome"), falling back to the prettified file stem. Results are
/// cached by path because the mixer polls while it is open.
pub(crate) unsafe fn friendly_process_name(path: &str) -> String {
    let cache = PROCESS_NAME_CACHE.get_or_init(|| std::sync::Mutex::new(HashMap::new()));
    if let Ok(guard) = cache.lock() {
        if let Some(name) = guard.get(path) {
            return name.clone();
        }
    }
    let name = friendly_process_name_uncached(path);
    if let Ok(mut guard) = cache.lock() {
        guard.insert(path.to_string(), name.clone());
    }
    name
}

unsafe fn friendly_process_name_uncached(path: &str) -> String {
    use windows::Win32::Storage::FileSystem::{
        GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
    };

    let wide: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
    let filename = windows::core::PCWSTR(wide.as_ptr());

    'description: {
        let size = GetFileVersionInfoSizeW(filename, None);
        if size == 0 {
            break 'description;
        }
        let mut data = vec![0u8; size as usize];
        if GetFileVersionInfoW(filename, None, size, data.as_mut_ptr() as *mut _).is_err() {
            break 'description;
        }

        // FileDescription lives under a language/codepage pair taken from the
        // translation table; the first entry is what Explorer shows.
        let mut trans_ptr: *mut core::ffi::c_void = std::ptr::null_mut();
        let mut trans_len = 0u32;
        if !VerQueryValueW(
            data.as_ptr() as *const _,
            windows::core::w!("\\VarFileInfo\\Translation"),
            &mut trans_ptr,
            &mut trans_len,
        )
        .as_bool()
            || trans_len < 4
            || trans_ptr.is_null()
        {
            break 'description;
        }
        // Translation entries are (LANGID, codepage) u16 pairs. Require a full
        // four-byte pair, then read it byte-wise so the pointer can't be
        // dereferenced short or with an alignment assumption.
        let translation = std::slice::from_raw_parts(trans_ptr as *const u8, 4);
        let lang = u16::from_le_bytes([translation[0], translation[1]]);
        let codepage = u16::from_le_bytes([translation[2], translation[3]]);

        let query = format!("\\StringFileInfo\\{lang:04x}{codepage:04x}\\FileDescription");
        let query_wide: Vec<u16> = query.encode_utf16().chain(std::iter::once(0)).collect();
        let mut value_ptr: *mut core::ffi::c_void = std::ptr::null_mut();
        let mut value_len = 0u32;
        if !VerQueryValueW(
            data.as_ptr() as *const _,
            windows::core::PCWSTR(query_wide.as_ptr()),
            &mut value_ptr,
            &mut value_len,
        )
        .as_bool()
            || value_len == 0
            || value_ptr.is_null()
        {
            break 'description;
        }

        let chars = std::slice::from_raw_parts(value_ptr as *const u16, value_len as usize);
        let description = String::from_utf16_lossy(chars)
            .trim_end_matches('\0')
            .trim()
            .to_string();
        if !description.is_empty() {
            return description;
        }
    }

    std::path::Path::new(path)
        .file_stem()
        .and_then(|s| s.to_str())
        .map(|stem| {
            let mut chars = stem.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                None => stem.to_string(),
            }
        })
        .unwrap_or_else(|| "Unknown app".to_string())
}

/// Calls `f` for every live audio session on every active render endpoint.
/// Initializes COM on the calling thread and balances it before returning.
unsafe fn for_each_audio_session<F: FnMut(&windows::Win32::Media::Audio::IAudioSessionControl2)>(
    mut f: F,
) -> Result<(), String> {
    use windows::Win32::Media::Audio::{
        eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
        DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    let com_initialized = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
    let result = (|| -> Result<(), String> {
        let enumerator: IMMDeviceEnumerator = CoCreateInstance(
            &windows::Win32::Media::Audio::MMDeviceEnumerator,
            None,
            CLSCTX_ALL,
        )
        .map_err(|e| e.to_string())?;
        // Windows' volume mixer lists sessions per output device, and per-app
        // output routing (Windows 11) can put an app on a non-default device,
        // so scan every active render endpoint instead of only the default one.
        let devices = enumerator
            .EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)
            .map_err(|e| e.to_string())?;
        let device_count = devices.GetCount().map_err(|e| e.to_string())?;
        for i in 0..device_count {
            let Ok(device) = devices.Item(i) else {
                continue;
            };
            let Ok(manager) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                continue;
            };
            let Ok(sessions) = manager.GetSessionEnumerator() else {
                continue;
            };
            let Ok(count) = sessions.GetCount() else {
                continue;
            };
            for j in 0..count {
                let Ok(control) = sessions.GetSession(j) else {
                    continue;
                };
                let Ok(control) = control.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                f(&control);
            }
        }
        Ok(())
    })();
    if com_initialized {
        CoUninitialize();
    }
    result
}

/// Active windows with an audio session on the default output device,
/// de-duplicated by process and sorted with currently-playing apps first.
#[tauri::command]
pub async fn get_audio_sessions() -> Result<Vec<AudioSessionInfo>, String> {
    tauri::async_runtime::spawn_blocking(|| unsafe {
        use std::collections::HashSet;
        use windows::Win32::Media::Audio::{
            AudioSessionStateActive, AudioSessionStateExpired, ISimpleAudioVolume,
        };

        let own_pid = std::process::id();
        let mut seen: HashSet<u32> = HashSet::new();
        let mut found: Vec<(AudioSessionInfo, bool)> = Vec::new();

        for_each_audio_session(|control| {
            // Only S_OK marks the system-sounds session; S_FALSE is an ordinary app.
            if control.IsSystemSoundsSession() == windows::Win32::Foundation::S_OK {
                return;
            }
            let Ok(pid) = control.GetProcessId() else {
                return;
            };
            if pid == 0 || pid == own_pid || !seen.insert(pid) {
                return;
            }
            let state = control.GetState().unwrap_or_default();
            if state == AudioSessionStateExpired {
                seen.remove(&pid);
                return;
            }
            let Ok(volume_ctl) = control.cast::<ISimpleAudioVolume>() else {
                return;
            };
            let process_path = process_image_path(pid);
            let name = match process_path.as_deref() {
                Some(path) => friendly_process_name(path),
                None => format!("Process {pid}"),
            };
            found.push((
                AudioSessionInfo {
                    pid,
                    name,
                    process_path,
                    volume: volume_ctl.GetMasterVolume().unwrap_or(1.0),
                    is_muted: volume_ctl.GetMute().map(|m| m.as_bool()).unwrap_or(false),
                },
                state == AudioSessionStateActive,
            ));
        })?;

        found.sort_by(|a, b| {
            b.1.cmp(&a.1)
                .then_with(|| a.0.name.to_lowercase().cmp(&b.0.name.to_lowercase()))
        });
        Ok(found.into_iter().map(|(info, _)| info).collect())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn set_app_volume(pid: u32, volume: f32) -> Result<(), String> {
    let volume = volume.clamp(0.0, 1.0);
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::Media::Audio::ISimpleAudioVolume;

        for_each_audio_session(|control| {
            if control.GetProcessId().ok() != Some(pid) {
                return;
            }
            if let Ok(volume_ctl) = control.cast::<ISimpleAudioVolume>() {
                let _ = volume_ctl.SetMasterVolume(volume, std::ptr::null());
                if volume > 0.0 {
                    let _ = volume_ctl.SetMute(false, std::ptr::null());
                }
            }
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn set_app_mute(pid: u32, muted: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::Media::Audio::ISimpleAudioVolume;

        for_each_audio_session(|control| {
            if control.GetProcessId().ok() != Some(pid) {
                return;
            }
            if let Ok(volume_ctl) = control.cast::<ISimpleAudioVolume>() {
                let _ = volume_ctl.SetMute(muted, std::ptr::null());
            }
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Reports the on-screen bounds of the expanded mixer panel (overlay CSS px)
/// so the mouse hook keeps forwarding cursor events while it is open.
#[tauri::command]
pub fn set_volume_mixer_rect(x: f64, y: f64, width: f64, height: f64) {
    if let Ok(mut rect) = VOLUME_MIXER_RECT.lock() {
        *rect = Some((x, y, width, height));
    }
}

#[tauri::command]
pub fn clear_volume_mixer_rect() {
    if let Ok(mut rect) = VOLUME_MIXER_RECT.lock() {
        *rect = None;
    }
}

/// Unregisters the notch and dock AppBars so Windows gives their work area back.
pub fn release_appbars(handle: &AppHandle) {
    if let Some(w) = handle.get_webview_window("main") {
        if let Ok(hwnd) = w.hwnd() {
            unregister_appbar_native(hwnd);
        }
    }
    if let Some(w) = handle.get_webview_window("dock") {
        if let Ok(hwnd) = w.hwnd() {
            unregister_appbar_native(hwnd);
        }
    }
    MAIN_APPBAR_REGISTERED.store(false, Ordering::Relaxed);
    DOCK_APPBAR_REGISTERED.store(false, Ordering::Relaxed);
}

/// Restore the native taskbar, unregister Bloom's appbars, and exit gracefully.
/// Shared by the tray menu, the in-app Quit button, and the window CloseRequested
/// handlers so that any shutdown path (including Task Manager's WM_CLOSE) behaves
/// identically.
pub fn restore_taskbar_and_exit(handle: &AppHandle) {
    if let Err(error) = crate::wifi::stop_wifi_notifications() {
        crate::diagnostics::record(
            "shutdown",
            &format!("Wi-Fi watcher stop failed: {error}"),
        );
    }
    if let Err(error) = crate::notifications::stop_listener() {
        crate::diagnostics::record(
            "shutdown",
            &format!("notification listener stop failed: {error}"),
        );
    }
    crate::diagnostics::record("shutdown", "restoring taskbar and releasing AppBars");
    SHUTTING_DOWN.store(true, Ordering::Relaxed);
    release_appbars(handle);
    set_taskbar_visibility(true, true);
    NATIVE_TASKBAR_HIDDEN.store(false, Ordering::Relaxed);
    crate::services::set_native_osd_suppressed(false);
    // Destroy all webview windows before exiting so Chromium's UnregisterClass for
    // Chrome_WidgetWin_0 finds no open windows (avoids the harmless Error=1412 log).
    for (_, w) in handle.webview_windows() {
        let _ = w.destroy();
    }
    handle.exit(0);
}

#[tauri::command]
pub async fn quit_bloom(handle: AppHandle) {
    restore_taskbar_and_exit(&handle);
}

#[tauri::command]
pub async fn restart_bloom(handle: AppHandle) {
    if let Err(error) = crate::wifi::stop_wifi_notifications() {
        crate::diagnostics::record(
            "restart",
            &format!("Wi-Fi watcher stop failed: {error}"),
        );
    }
    if let Err(error) = crate::notifications::stop_listener() {
        crate::diagnostics::record(
            "restart",
            &format!("notification listener stop failed: {error}"),
        );
    }
    crate::diagnostics::record("restart", "restoring taskbar and releasing AppBars");
    SHUTTING_DOWN.store(true, Ordering::Relaxed);
    release_appbars(&handle);
    if let Some(w) = handle.get_webview_window("settings") {
        let _ = w.destroy();
    }
    set_taskbar_visibility(true, true);
    NATIVE_TASKBAR_HIDDEN.store(false, Ordering::Relaxed);
    crate::services::set_native_osd_suppressed(false);
    close_single_instance_handles();
    handle.restart();
}

#[tauri::command]
pub async fn close_window(hwnd: isize) {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{PostMessageW, WM_CLOSE};
        let hwnd = HWND(hwnd as *mut _);
        let _ = PostMessageW(
            Some(hwnd),
            WM_CLOSE,
            windows::Win32::Foundation::WPARAM(0),
            windows::Win32::Foundation::LPARAM(0),
        );
    })
    .await
    .unwrap_or_default();
}

#[tauri::command]
pub async fn force_close_window(hwnd: isize) {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, WPARAM};
        use windows::Win32::System::Threading::{OpenProcess, TerminateProcess, PROCESS_TERMINATE};
        use windows::Win32::UI::WindowsAndMessaging::{
            FindWindowExW, GetClassNameW, GetWindowThreadProcessId, IsWindow, PostMessageW, WM_CLOSE,
        };

        let hwnd = HWND(hwnd as *mut _);
        if !IsWindow(Some(hwnd)).as_bool() {
            return;
        }

        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 || pid == std::process::id() {
            return;
        }

        let mut class_buf = [0u16; 256];
        let class_len = GetClassNameW(hwnd, &mut class_buf);
        let class_name = String::from_utf16_lossy(&class_buf[..class_len as usize]);

        let mut target_pid = pid;
        if class_name == "ApplicationFrameWindow" {
            let core_window = FindWindowExW(
                Some(hwnd),
                None,
                windows::core::w!("Windows.UI.Core.CoreWindow"),
                None,
            );
            if let Ok(cw) = core_window {
                if !cw.0.is_null() {
                    let mut child_pid = 0u32;
                    GetWindowThreadProcessId(cw, Some(&mut child_pid));
                    if child_pid != 0 && child_pid != pid && child_pid != std::process::id() {
                        target_pid = child_pid;
                    }
                }
            }
        }

        // Avoid terminating ApplicationFrameHost.exe if child window wasn't resolved
        if class_name == "ApplicationFrameWindow" && target_pid == pid {
            let _ = PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0));
            return;
        }

        // Avoid terminating explorer.exe (the Windows Shell / Desktop)
        if let Some(path) = process_image_path(target_pid) {
            let lower = path.to_lowercase();
            if lower.ends_with("explorer.exe") {
                let _ = PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0));
                return;
            }
        }

        if let Ok(handle) = OpenProcess(PROCESS_TERMINATE, false, target_pid) {
            let _ = TerminateProcess(handle, 1);
            let _ = CloseHandle(handle);
            if class_name == "ApplicationFrameWindow" {
                let _ = PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0));
            }
        } else {
            let _ = PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0));
        }

        crate::services::notify_windows_changed();
    })
    .await
    .unwrap_or_default();
}

fn re_register_appbars(app: &AppHandle, settings: &HashMap<String, serde_json::Value>) {
    // Reconcile the notch from the live mode: a scale change alters the
    // reserved strip height, and peek/smart must never hold a reservation.
    crate::services::reconcile_main_appbar(app);
    if settings.contains_key("bloom-dock-mode") || crate::utils::dock_enabled() {
        if let Some(dock_win) = app.get_webview_window("dock") {
            crate::services::reposition_dock(app, dock_win);
        }
    }
}

fn apply_window_positions(app: &AppHandle) {
    crate::services::reconcile_main_appbar(app);
    if let Some(dock_win) = app.get_webview_window("dock") {
        if DOCK_APPBAR_REGISTERED.load(Ordering::Relaxed) {
            if let Ok(hwnd) = dock_win.hwnd() {
                crate::services::unregister_appbar_native(hwnd);
            }
            DOCK_APPBAR_REGISTERED.store(false, Ordering::Relaxed);
        }
        crate::services::reposition_dock(app, dock_win);
    }
    crate::services::sync_overlays(app);
}

#[tauri::command]
pub fn save_setting(app: AppHandle, key: String, value: serde_json::Value) -> Result<(), String> {
    let path = crate::utils::settings_file_path(&app)?;
    let settings = crate::utils::save_setting_file(&path, key.clone(), value)?;

    // Broadcast so all windows sync — emit the key as-is (bloom-prefixed)
    let _ = app.emit(
        "settings-changed",
        serde_json::json!({ "key": &key, "value": &settings[&key] }),
    );

    if key == "bloom-scale" {
        re_register_appbars(&app, &settings);
    } else if matches!(
        key.as_str(),
        "bloom-dock-position"
            | "bloom-notch-position"
            | "bloom-dock-display"
            | "bloom-notch-display"
            | "bloom-overlay-display"
    ) {
        apply_window_positions(&app);
    } else if key == "bloom-dock-enabled" {
        let enable = settings
            .get("bloom-dock-enabled")
            .and_then(|v| v.as_str())
            .map(|v| v == "true")
            .unwrap_or(true);
        if !enable {
            disable_dock(&app);
        } else {
            let saved_mode = crate::utils::get_setting_str(&app, "bloom-dock-mode")
                .unwrap_or_else(|| "smart".to_string());
            let a = app.clone();
            tauri::async_runtime::spawn(async move {
                init_dock(a, saved_mode).await;
            });
        }
    }
    Ok(())
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct MonitorPayload {
    pub id: String,
    pub name: String,
    pub is_primary: bool,
    pub width: u32,
    pub height: u32,
    pub scale_factor: f64,
}

#[tauri::command]
pub fn get_available_monitors(app: AppHandle) -> Vec<MonitorPayload> {
    let Ok(monitors) = app.available_monitors() else {
        return Vec::new();
    };
    let primary = app.primary_monitor().ok().flatten();
    let primary_pos = primary.as_ref().map(|p| *p.position());

    monitors
        .into_iter()
        .enumerate()
        .map(|(idx, m)| {
            let pos = *m.position();
            let is_primary = primary_pos.as_ref().map(|p| *p == pos).unwrap_or(idx == 0);
            let size = *m.size();
            let raw_name = m.name().map(|s| s.to_string()).unwrap_or_else(|| format!("Display {}", idx + 1));
            let friendly_name = if is_primary {
                format!("Display {} (Primary) - {}x{}", idx + 1, size.width, size.height)
            } else {
                format!("Display {} - {}x{}", idx + 1, size.width, size.height)
            };
            let id = if is_primary {
                "primary".to_string()
            } else {
                raw_name
            };
            MonitorPayload {
                id,
                name: friendly_name,
                is_primary,
                width: size.width,
                height: size.height,
                scale_factor: m.scale_factor(),
            }
        })
        .collect()
}

#[tauri::command]
pub fn load_settings(app: AppHandle) -> Result<HashMap<String, serde_json::Value>, String> {
    let path = crate::utils::settings_file_path(&app)?;
    crate::utils::read_settings_file(&path)
}

/// Whether settings.json exists and parses, which load_settings can't tell
/// apart from a missing file since both load as an empty map.
#[tauri::command]
pub fn settings_file_readable(app: AppHandle) -> bool {
    crate::utils::settings_file_path(&app)
        .is_ok_and(|path| path.exists() && crate::utils::read_settings_file(&path).is_ok())
}

#[tauri::command]
pub async fn capture_window_thumbnail(
    hwnd: isize,
    max_width: u32,
    max_height: u32,
) -> Result<Option<(String, i64)>, String> {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{IsIconic, IsWindow};

        let hwnd = HWND(hwnd as *mut _);
        if !IsWindow(Some(hwnd)).as_bool() {
            return None;
        }

        let hwnd_key = hwnd.0 as isize;
        let is_minimized = IsIconic(hwnd).as_bool();

        let mut focus_time = 0i64;
        if let Some(map) = crate::state::FOCUS_TIMESTAMPS.get() {
            if let Ok(guard) = map.lock() {
                focus_time = guard.get(&hwnd_key).copied().unwrap_or(0);
            }
        }

        if is_minimized {
            // Never restore a minimized window to capture it: that briefly
            // un-minimizes it on screen. Thumbnails are kept warm by the
            // minimize/focus window hooks, so minimized windows normally have
            // a cached image already; without one we simply show no preview.
            let cached_img = if let Some(cache) = crate::state::THUMBNAIL_CACHE.get() {
                cache
                    .lock()
                    .ok()
                    .and_then(|g| g.get(&hwnd_key).map(|(img, _)| img.clone()))
            } else {
                None
            };
            return cached_img.map(|img| (img, focus_time));
        }

        let result = crate::utils::capture_hwnd_to_base64(hwnd, max_width, max_height);

        if let Some(ref img) = result {
            crate::services::cache_thumbnail(hwnd_key, img.clone());
        }

        result.map(|img| (img, focus_time))
    })
    .await
    .map_err(|e| e.to_string())
}

// ── Radio helpers — Windows Runtime Windows.Devices.Radios ───────────────────
// Replaces PowerShell -ExecutionPolicy Bypass scripts for WiFi/Bluetooth state.

fn get_radio_state_sync(kind: windows::Devices::Radios::RadioKind) -> Result<bool, String> {
    use windows::Devices::Radios::{Radio, RadioState};
    unsafe {
        let _ = windows::Win32::System::Com::CoInitializeEx(
            None,
            windows::Win32::System::Com::COINIT_MULTITHREADED,
        );
    }
    let radios = Radio::GetRadiosAsync()
        .and_then(|op| op.join())
        .map_err(|e| e.to_string())?;
    for i in 0..radios.Size().unwrap_or(0) {
        if let Ok(radio) = radios.GetAt(i) {
            if radio.Kind().ok() == Some(kind) {
                return Ok(radio.State().ok() == Some(RadioState::On));
            }
        }
    }
    Ok(false)
}

fn set_radio_state_sync(
    kind: windows::Devices::Radios::RadioKind,
    enabled: bool,
) -> Result<(), String> {
    use windows::Devices::Radios::{Radio, RadioState};
    unsafe {
        let _ = windows::Win32::System::Com::CoInitializeEx(
            None,
            windows::Win32::System::Com::COINIT_MULTITHREADED,
        );
    }
    let _ = Radio::RequestAccessAsync().and_then(|op| op.join());
    let radios = Radio::GetRadiosAsync()
        .and_then(|op| op.join())
        .map_err(|e| e.to_string())?;
    for i in 0..radios.Size().unwrap_or(0) {
        if let Ok(radio) = radios.GetAt(i) {
            if radio.Kind().ok() == Some(kind) {
                let target = if enabled {
                    RadioState::On
                } else {
                    RadioState::Off
                };
                let status = radio
                    .SetStateAsync(target)
                    .and_then(|op| op.join())
                    .map_err(|e| e.to_string())?;
                if status == windows::Devices::Radios::RadioAccessStatus::Allowed {
                    return Ok(());
                } else {
                    return Err(format!("Radio state change status: {:?}", status));
                }
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub fn get_volume() -> f32 {
    crate::state::display_control_state().current_volume() as f32 / 100.0
}

/// Live volume and mute state of the default render endpoint, also refreshing
/// the cache `get_volume` reads. The system worker only emits `volume-change`
/// when the value differs from its last poll, and its first poll happens before
/// the overlay webview can register listeners, so HUDs must seed themselves
/// with this instead of the cached default.
#[tauri::command]
pub async fn get_volume_state() -> Result<VolumeChangeEvent, String> {
    let display_state = crate::state::display_control_state();
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
        use windows::Win32::Media::Audio::{eConsole, eRender, IMMDeviceEnumerator};
        use windows::Win32::System::Com::{
            CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
        };

        let com_initialized = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let result = (|| -> Result<VolumeChangeEvent, String> {
            let enumerator: IMMDeviceEnumerator = CoCreateInstance(
                &windows::Win32::Media::Audio::MMDeviceEnumerator,
                None,
                CLSCTX_ALL,
            )
            .map_err(|e| e.to_string())?;
            let device = enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(|e| e.to_string())?;
            let endpoint: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| e.to_string())?;
            let volume = endpoint
                .GetMasterVolumeLevelScalar()
                .map_err(|e| e.to_string())?;
            let is_muted = endpoint.GetMute().map(|m| m.as_bool()).unwrap_or(false);
            display_state.set_current_volume((volume * 100.0) as u32);
            Ok(VolumeChangeEvent { volume, is_muted })
        })();
        if com_initialized {
            CoUninitialize();
        }
        result
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn get_brightness() -> u32 {
    crate::state::display_control_state().current_brightness()
}

/// Wi-Fi radio and association state, so the notch quick settings tile can show
/// Off / On / the connected network. The radio state alone only says Wi-Fi is
/// on, so the WLAN API supplies the association.
#[tauri::command]
pub async fn get_wifi_status() -> Result<WifiStatus, String> {
    tauri::async_runtime::spawn_blocking(|| -> Result<WifiStatus, String> {
        let enabled = get_radio_state_sync(windows::Devices::Radios::RadioKind::WiFi)?;
        let ssid = if enabled {
            crate::wifi::connected_ssid()
        } else {
            None
        };
        let (ip, vpn) = if ssid.is_some() {
            crate::wifi::get_network_details()
        } else {
            (None, None)
        };
        Ok(WifiStatus {
            enabled,
            connected: ssid.is_some(),
            ssid,
            ip,
            vpn,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn set_wifi_state(enabled: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        set_radio_state_sync(windows::Devices::Radios::RadioKind::WiFi, enabled)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn wifi_toggle() -> Result<bool, String> {
    let current = get_wifi_status().await?;
    let next = !current.enabled;
    set_wifi_state(next).await?;
    Ok(next)
}

#[tauri::command]
pub async fn get_bluetooth_state() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(|| {
        get_radio_state_sync(windows::Devices::Radios::RadioKind::Bluetooth)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn set_bluetooth_state(enabled: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        set_radio_state_sync(windows::Devices::Radios::RadioKind::Bluetooth, enabled)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn bluetooth_toggle() -> Result<bool, String> {
    let current = get_bluetooth_state().await?;
    let next = !current;
    set_bluetooth_state(next).await?;
    Ok(next)
}

// Settings openers — use ShellExecuteA directly instead of spawning powershell

#[tauri::command]
pub fn open_bluetooth_settings() {
    unsafe {
        use windows::Win32::UI::Shell::ShellExecuteA;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let _ = ShellExecuteA(
            None,
            windows::core::PCSTR(c"open".as_ptr() as *const u8),
            windows::core::PCSTR(c"ms-settings:bluetooth".as_ptr() as *const u8),
            windows::core::PCSTR::null(),
            windows::core::PCSTR::null(),
            SW_SHOWNORMAL,
        );
    }
}

#[tauri::command]
pub fn open_airplane_mode_settings() {
    unsafe {
        use windows::Win32::UI::Shell::ShellExecuteA;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let _ = ShellExecuteA(
            None,
            windows::core::PCSTR(c"open".as_ptr() as *const u8),
            windows::core::PCSTR(c"ms-settings:network-airplanemode".as_ptr() as *const u8),
            windows::core::PCSTR::null(),
            windows::core::PCSTR::null(),
            SW_SHOWNORMAL,
        );
    }
}

#[tauri::command]
pub fn set_brightness(app: AppHandle, brightness: u32) {
    let val = brightness.min(100);
    let display_state = crate::state::display_control_state();
    display_state.set_current_brightness(val);
    display_state.set_last_brightness_change_ms(crate::utils::get_now_ms());
    let _ = app.emit(
        "brightness-change",
        BrightnessChangeEvent { brightness: val },
    );
    if let Some(tx) = crate::state::BRIGHTNESS_SENDER.get() {
        let _ = tx.send(val);
    }
}

#[derive(Clone, serde::Serialize)]
pub struct SystemPowerStatusPayload {
    pub is_charging: bool,
    pub has_battery: bool,
    pub battery_level: u8,
    pub ac_status: u8,
}

#[tauri::command]
pub fn get_system_power_status() -> Result<SystemPowerStatusPayload, String> {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    let mut status = SYSTEM_POWER_STATUS::default();
    unsafe {
        GetSystemPowerStatus(&mut status).map_err(|e| e.to_string())?;
    }
    let is_charging = status.ACLineStatus == 1;
    let has_battery = status.BatteryFlag != 128 && status.BatteryFlag != 255;
    let battery_level = if status.BatteryLifePercent <= 100 {
        status.BatteryLifePercent
    } else {
        100
    };
    Ok(SystemPowerStatusPayload {
        is_charging,
        has_battery,
        battery_level,
        ac_status: status.ACLineStatus,
    })
}

#[tauri::command]
pub async fn get_battery_saver_state() -> Result<bool, String> {
    // Uses Windows Runtime PowerManager — no PowerShell required.
    tauri::async_runtime::spawn_blocking(|| {
        unsafe {
            let _ = windows::Win32::System::Com::CoInitializeEx(
                None,
                windows::Win32::System::Com::COINIT_MULTITHREADED,
            );
        }
        use windows::System::Power::{EnergySaverStatus, PowerManager};
        match PowerManager::EnergySaverStatus() {
            Ok(status) => Ok(status == EnergySaverStatus::On),
            Err(_) => Ok(false), // No battery / not supported on this device
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn open_battery_saver_settings() {
    unsafe {
        use windows::Win32::UI::Shell::ShellExecuteA;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let _ = ShellExecuteA(
            None,
            windows::core::PCSTR(c"open".as_ptr() as *const u8),
            windows::core::PCSTR(c"ms-settings:batterysaver".as_ptr() as *const u8),
            windows::core::PCSTR::null(),
            windows::core::PCSTR::null(),
            SW_SHOWNORMAL,
        );
    }
}

// --- System metrics for status widgets ---

#[tauri::command]
pub fn get_cpu_usage() -> Result<u32, String> {
    use std::sync::atomic::{AtomicU64, Ordering};
    static LAST_IDLE: AtomicU64 = AtomicU64::new(0);
    static LAST_KERNEL: AtomicU64 = AtomicU64::new(0);
    static LAST_USER: AtomicU64 = AtomicU64::new(0);

    unsafe {
        let mut idle = windows::Win32::Foundation::FILETIME::default();
        let mut kernel = windows::Win32::Foundation::FILETIME::default();
        let mut user = windows::Win32::Foundation::FILETIME::default();
        windows::Win32::System::Threading::GetSystemTimes(
            Some(&mut idle),
            Some(&mut kernel),
            Some(&mut user),
        )
        .map_err(|e| format!("GetSystemTimes failed: {e}"))?;

        let idle_u64 = (idle.dwHighDateTime as u64) << 32 | idle.dwLowDateTime as u64;
        let kernel_u64 = (kernel.dwHighDateTime as u64) << 32 | kernel.dwLowDateTime as u64;
        let user_u64 = (user.dwHighDateTime as u64) << 32 | user.dwLowDateTime as u64;

        let prev_idle = LAST_IDLE.swap(idle_u64, Ordering::Relaxed);
        let prev_kernel = LAST_KERNEL.swap(kernel_u64, Ordering::Relaxed);
        let prev_user = LAST_USER.swap(user_u64, Ordering::Relaxed);

        let idle_delta = idle_u64.saturating_sub(prev_idle);
        let kernel_delta = kernel_u64.saturating_sub(prev_kernel);
        let user_delta = user_u64.saturating_sub(prev_user);
        let total = kernel_delta + user_delta;

        if total == 0 {
            return Ok(0);
        }
        let usage = ((total - idle_delta) * 100) / total;
        Ok(usage as u32)
    }
}

#[tauri::command]
pub fn get_ram_usage() -> Result<f32, String> {
    unsafe {
        let mut mem = windows::Win32::System::SystemInformation::MEMORYSTATUSEX::default();
        mem.dwLength =
            std::mem::size_of::<windows::Win32::System::SystemInformation::MEMORYSTATUSEX>() as u32;
        windows::Win32::System::SystemInformation::GlobalMemoryStatusEx(&mut mem)
            .map_err(|e| format!("GlobalMemoryStatusEx failed: {e}"))?;
        Ok(mem.dwMemoryLoad as f32)
    }
}

#[tauri::command]
pub fn get_disk_space() -> Result<u64, String> {
    unsafe {
        let mut free_bytes = 0u64;
        let mut total_bytes = 0u64;
        let mut total_free = 0u64;
        windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(
            windows::core::w!("C:\\"),
            Some(&mut free_bytes),
            Some(&mut total_bytes),
            Some(&mut total_free),
        )
        .map_err(|e| format!("GetDiskFreeSpaceEx failed: {e}"))?;
        Ok(free_bytes / (1024 * 1024 * 1024))
    }
}

#[tauri::command]
pub fn get_network_speed() -> Result<(u64, u64), String> {
    use std::sync::{Mutex, OnceLock};
    use std::time::Instant;
    static LAST_SAMPLE: OnceLock<Mutex<Option<(Instant, u64, u64)>>> = OnceLock::new();

    let (mut total_in, mut total_out) = (0u64, 0u64);
    unsafe {
        // GetIfTable2 allocates the table and writes its address here.
        let mut out = std::mem::MaybeUninit::<
            *mut windows::Win32::NetworkManagement::IpHelper::MIB_IF_TABLE2,
        >::uninit();
        let ret = windows::Win32::NetworkManagement::IpHelper::GetIfTable2(out.as_mut_ptr());
        if !ret.is_ok() {
            return Err(format!("GetIfTable2 failed: {ret:?}"));
        }
        let Some(table) = std::ptr::NonNull::new(out.assume_init()) else {
            return Err("GetIfTable2 returned no table".to_string());
        };
        let table_ptr = table.as_ptr();
        // `Table` is declared with one element but holds `NumEntries` rows, so
        // read them through a pointer to the whole allocation, not the array.
        let rows = std::slice::from_raw_parts(
            std::ptr::addr_of!((*table_ptr).Table)
                .cast::<windows::Win32::NetworkManagement::IpHelper::MIB_IF_ROW2>(),
            table.as_ref().NumEntries as usize,
        );
        for row in rows {
            total_in = total_in.saturating_add(row.InOctets);
            total_out = total_out.saturating_add(row.OutOctets);
        }
        windows::Win32::NetworkManagement::IpHelper::FreeMibTable(table_ptr as *const _);
    }

    let now = Instant::now();
    let mut last = LAST_SAMPLE
        .get_or_init(|| Mutex::new(None))
        .lock()
        .map_err(|e| e.to_string())?;
    let speed = if let Some((previous, sent, recv)) = *last {
        let elapsed_ms = now.duration_since(previous).as_millis().max(1);
        let rate = |current: u64, previous: u64| {
            ((current.saturating_sub(previous) as u128 * 1000) / elapsed_ms).min(u64::MAX as u128)
                as u64
        };
        (rate(total_out, sent), rate(total_in, recv))
    } else {
        (0, 0)
    };
    *last = Some((now, total_out, total_in));
    Ok(speed)
}

#[tauri::command]
pub fn get_windows_accent_color() -> Option<String> {
    unsafe {
        use windows::Win32::System::Registry::{
            RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY_CURRENT_USER, KEY_READ, REG_BINARY,
            REG_DWORD,
        };

        // 1. Try reading AccentPalette from Explorer\Accent for the true system accent color
        let subkey =
            windows::core::w!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Accent");
        let mut hkey = windows::Win32::System::Registry::HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, subkey, Some(0), KEY_READ, &mut hkey).is_ok() {
            let mut value_type = REG_BINARY;
            let mut palette = [0u8; 32];
            let mut value_size = 32u32;
            let val_name = windows::core::w!("AccentPalette");
            if RegQueryValueExW(
                hkey,
                val_name,
                None,
                Some(&mut value_type),
                Some(palette.as_mut_ptr()),
                Some(&mut value_size),
            )
            .is_ok()
            {
                let _ = RegCloseKey(hkey);
                if value_size >= 15 {
                    // bytes 12, 13, 14 are R, G, B of the active accent color
                    let r = palette[12];
                    let g = palette[13];
                    let b = palette[14];
                    return Some(format!("#{:02x}{:02x}{:02x}", r, g, b));
                }
            } else {
                let _ = RegCloseKey(hkey);
            }
        }

        // 2. Fallback to DWM\AccentColor
        let subkey = windows::core::w!("Software\\Microsoft\\Windows\\DWM");
        let mut hkey = windows::Win32::System::Registry::HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, subkey, Some(0), KEY_READ, &mut hkey).is_ok() {
            let mut value_type = REG_DWORD;
            let mut color_val = 0u32;
            let mut value_size = std::mem::size_of::<u32>() as u32;
            let val_name = windows::core::w!("AccentColor");
            if RegQueryValueExW(
                hkey,
                val_name,
                None,
                Some(&mut value_type),
                Some(&mut color_val as *mut u32 as *mut u8),
                Some(&mut value_size),
            )
            .is_ok()
            {
                let _ = RegCloseKey(hkey);
                // color_val is AABBGGRR (ABGR format)
                let r = (color_val & 0xff) as u8;
                let g = ((color_val >> 8) & 0xff) as u8;
                let b = ((color_val >> 16) & 0xff) as u8;
                return Some(format!("#{:02x}{:02x}{:02x}", r, g, b));
            }
            let _ = RegCloseKey(hkey);
        }
    }
    None
}

#[tauri::command]
pub fn get_system_accent_color() -> Result<String, String> {
    // Try reading registry first for exact Windows accent color
    if let Some(color) = get_windows_accent_color() {
        return Ok(color);
    }

    // Fallback to DwmGetColorizationColor
    unsafe {
        let mut color = 0u32;
        let mut opaque = windows::core::BOOL(0);
        if windows::Win32::Graphics::Dwm::DwmGetColorizationColor(&mut color, &mut opaque).is_ok() {
            let r = ((color >> 16) & 0xff) as u8;
            let g = ((color >> 8) & 0xff) as u8;
            let b = (color & 0xff) as u8;
            let hex = format!("#{:02x}{:02x}{:02x}", r, g, b);
            Ok(hex)
        } else {
            Err("Failed to query colorization color".into())
        }
    }
}

/// Export and import both pick their file in a native dialog opened from
/// Rust, so the path a webview can influence never reaches the filesystem
/// commands. A script injection in any Bloom window would otherwise turn
/// these into arbitrary file read/write as the user.
#[tauri::command]
pub async fn export_settings_to_file(
    app: AppHandle,
    window: Window,
) -> Result<Option<String>, String> {
    if window.label() != "settings" {
        return Err("Settings export is only available from the Settings window".into());
    }
    let content = {
        let source = crate::utils::settings_file_path(&app)?;
        let _guard = SETTINGS_FILE_LOCK.lock().map_err(|e| e.to_string())?;
        let _file_guard = ethra_core::settings::lock_settings_file(&source)
            .map_err(|e| e.to_string())?;
        if !source.exists() {
            return Err("No settings file found".into());
        }
        let content = std::fs::read_to_string(&source).map_err(|e| e.to_string())?;
        // Validate it's valid JSON before offering it for export.
        crate::utils::read_settings_file(&source)?;
        content
    };

    let picked = tauri::async_runtime::spawn_blocking(move || {
        use tauri_plugin_dialog::DialogExt;
        app.dialog()
            .file()
            .set_parent(&window)
            .set_title("Export Bloom Settings")
            .set_file_name("bloom-settings.json")
            .add_filter("JSON", &["json"])
            .blocking_save_file()
    })
    .await
    .map_err(|e| e.to_string())?;

    let Some(file_path) = picked else {
        return Ok(None);
    };
    let path = file_path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, content).map_err(|e| format!("Failed to write file: {}", e))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn import_settings_from_file(
    app: AppHandle,
    window: Window,
) -> Result<Option<String>, String> {
    if window.label() != "settings" {
        return Err("Settings import is only available from the Settings window".into());
    }
    let picked = tauri::async_runtime::spawn_blocking({
        let app = app.clone();
        move || {
            use tauri_plugin_dialog::DialogExt;
            app.dialog()
                .file()
                .set_parent(&window)
                .set_title("Import Bloom Settings")
                .add_filter("JSON", &["json"])
                .blocking_pick_file()
        }
    })
    .await
    .map_err(|e| e.to_string())?;

    let Some(file_path) = picked else {
        return Ok(None);
    };
    let path = file_path.into_path().map_err(|e| e.to_string())?;
    let file = std::fs::File::open(&path).map_err(|e| format!("Failed to open file: {}", e))?;
    let size = file
        .metadata()
        .map_err(|e| format!("Failed to inspect file: {}", e))?
        .len();
    if size > MAX_SETTINGS_IMPORT_BYTES {
        return Err("Settings file exceeds the 1 MiB import limit".into());
    }
    let content = read_settings_import(file)?;
    apply_imported_settings(&app, &content)?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

const MAX_SETTINGS_IMPORT_BYTES: u64 = 1024 * 1024;

fn read_settings_import(reader: impl std::io::Read) -> Result<String, String> {
    use std::io::Read;

    // Bound the read as well as checking metadata, in case the file grows.
    let mut bytes = Vec::new();
    reader
        .take(MAX_SETTINGS_IMPORT_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("Failed to read file: {}", e))?;
    if bytes.len() as u64 > MAX_SETTINGS_IMPORT_BYTES {
        return Err("Settings file exceeds the 1 MiB import limit".into());
    }
    String::from_utf8(bytes).map_err(|e| format!("Settings file is not valid UTF-8: {}", e))
}

fn apply_imported_settings(app: &AppHandle, settings: &str) -> Result<(), String> {
    let imported: HashMap<String, serde_json::Value> =
        serde_json::from_str(settings.trim_start_matches('\u{feff}'))
            .map_err(|e| format!("Invalid JSON: {}", e))?;

    let path = crate::utils::settings_file_path(app)?;
    let _guard = SETTINGS_FILE_LOCK.lock().map_err(|e| e.to_string())?;
    let _file_guard = ethra_core::settings::lock_settings_file(&path)
        .map_err(|e| e.to_string())?;
    let previous = crate::utils::read_settings_file(&path)?;
    crate::utils::write_settings_file(&path, &imported)?;
    crate::utils::replace_settings_cache(imported.clone());
    drop(_file_guard);
    drop(_guard);

    // Broadcast changes for every imported key so all windows re-sync
    for (key, value) in &imported {
        let _ = app.emit(
            "settings-changed",
            serde_json::json!({ "key": key, "value": value }),
        );
    }

    // Keys the imported file doesn't have must leave each window's localStorage
    // mirror too, or they come back from it on the next start. Same sentinels
    // as reset_settings are kept.
    let keep = ["bloom-first-run", "bloom-app-version"];
    for key in previous.keys().filter(|key| {
        key.starts_with("bloom-") && !keep.contains(&key.as_str()) && !imported.contains_key(*key)
    }) {
        let _ = app.emit(
            "settings-external-changed",
            serde_json::json!({ "key": key, "value": null }),
        );
    }

    if imported.get("bloom-scale").is_some() {
        re_register_appbars(app, &imported);
    } else {
        apply_window_positions(app);
    }

    Ok(())
}

#[tauri::command]
pub fn reset_settings(app: AppHandle) -> Result<(), String> {
    let path = crate::utils::settings_file_path(&app)?;

    // Keep non-Bloom keys (the file is user-editable) and the first-run/version
    // sentinels (lifecycle markers, not preferences — keeping them avoids
    // replaying the splash after a reset). Everything else falls back to
    // defaults in both the backend and the frontends.
    let keep = ["bloom-first-run", "bloom-app-version"];
    let _guard = SETTINGS_FILE_LOCK.lock().map_err(|e| e.to_string())?;
    let _file_guard = ethra_core::settings::lock_settings_file(&path)
        .map_err(|e| e.to_string())?;
    let mut settings = crate::utils::read_settings_file(&path)?;
    let removed: Vec<String> = settings
        .keys()
        .filter(|key| key.starts_with("bloom-") && !keep.contains(&key.as_str()))
        .cloned()
        .collect();
    for key in &removed {
        settings.remove(key);
    }

    crate::utils::write_settings_file(&path, &settings)?;
    crate::utils::replace_settings_cache(settings);
    drop(_file_guard);
    drop(_guard);

    // Mirror the external-edit watcher so every open window drops the removed
    // keys from localStorage. The caller restarts Bloom right after, but this
    // keeps the reset correct even if a window lingers.
    for key in removed {
        let _ = app.emit(
            "settings-external-changed",
            serde_json::json!({ "key": key, "value": null }),
        );
    }
    apply_window_positions(&app);
    Ok(())
}

pub fn setup_settings_watcher(app: AppHandle) {
    let settings_path = match crate::utils::settings_file_path(&app) {
        Ok(path) => path,
        Err(_) => return,
    };
    let settings_dir = match settings_path.parent() {
        Some(parent) => parent.to_path_buf(),
        None => return,
    };

    // Initialize SETTINGS_CACHE if not yet set (backup for race with init_settings_cache)
    let _ = crate::state::SETTINGS_CACHE.set(std::sync::Mutex::new(HashMap::new()));

    std::thread::spawn(move || {
        use windows::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
        use windows::Win32::Storage::FileSystem::{
            CreateFileW, ReadDirectoryChangesW, FILE_FLAG_BACKUP_SEMANTICS, FILE_LIST_DIRECTORY,
            FILE_NOTIFY_CHANGE_FILE_NAME, FILE_NOTIFY_CHANGE_LAST_WRITE, OPEN_EXISTING,
        };
        use windows::Win32::System::Threading::{CreateEventW, WaitForSingleObject, INFINITE};
        use windows::Win32::System::IO::OVERLAPPED;

        unsafe {
            let dir_path: Vec<u16> = settings_dir
                .to_string_lossy()
                .encode_utf16()
                .chain(std::iter::once(0))
                .collect();

            let dir_handle = match CreateFileW(
                windows::core::PCWSTR(dir_path.as_ptr()),
                FILE_LIST_DIRECTORY.0,
                windows::Win32::Storage::FileSystem::FILE_SHARE_READ
                    | windows::Win32::Storage::FileSystem::FILE_SHARE_WRITE
                    | windows::Win32::Storage::FileSystem::FILE_SHARE_DELETE,
                None,
                OPEN_EXISTING,
                FILE_FLAG_BACKUP_SEMANTICS,
                None,
            ) {
                Ok(h) if h != INVALID_HANDLE_VALUE => h,
                _ => return,
            };

            let h_event = match CreateEventW(None, false, false, None) {
                Ok(e) => e,
                Err(_) => {
                    let _ = CloseHandle(dir_handle);
                    return;
                }
            };

            let mut notify_buffer = [0u8; 4096];
            let mut bytes_returned = 0u32;
            let mut overlapped = OVERLAPPED::default();
            overlapped.hEvent = h_event;

            loop {
                let success = ReadDirectoryChangesW(
                    dir_handle,
                    notify_buffer.as_mut_ptr() as *mut _,
                    notify_buffer.len() as u32,
                    false,
                    FILE_NOTIFY_CHANGE_LAST_WRITE | FILE_NOTIFY_CHANGE_FILE_NAME,
                    Some(&mut bytes_returned),
                    Some(&mut overlapped),
                    None,
                );

                if success.is_err() {
                    break;
                }

                WaitForSingleObject(h_event, INFINITE);

                std::thread::sleep(std::time::Duration::from_millis(200));

                // Keep the file read and cache comparison in the same
                // transaction as writes from the four webviews. Otherwise a
                // delayed watcher read can roll the cache back after a save.
                let changes = {
                    let Ok(_file_guard) = SETTINGS_FILE_LOCK.lock() else {
                        continue;
                    };
                    let Ok(_path_guard) =
                        ethra_core::settings::lock_settings_file(&settings_path)
                    else {
                        continue;
                    };
                    crate::utils::read_settings_file(&settings_path)
                        .ok()
                        .map(|new_settings| {
                            let mut cache = crate::state::SETTINGS_CACHE
                                .get_or_init(|| std::sync::Mutex::new(HashMap::new()))
                                .lock()
                                .unwrap();

                            let mut changed = Vec::new();
                            for (key, value) in &new_settings {
                                if cache.get(key) != Some(value) {
                                    changed.push((key.clone(), value.clone()));
                                }
                            }

                            let removed: Vec<String> = cache
                                .keys()
                                .filter(|k| !new_settings.contains_key(*k))
                                .cloned()
                                .collect();

                            *cache = new_settings.clone();
                            (changed, removed)
                        })
                };
                if let Some((changed, removed)) = changes {
                    let position_changed = changed.iter().any(|(key, _)| {
                        matches!(key.as_str(), "bloom-dock-position" | "bloom-notch-position")
                    }) || removed.iter().any(|key| {
                        matches!(key.as_str(), "bloom-dock-position" | "bloom-notch-position")
                    });
                    // Both file and cache locks are released before emitting.
                    for (key, value) in &changed {
                        let _ = app.emit(
                            "settings-external-changed",
                            serde_json::json!({ "key": key, "value": value }),
                        );
                    }
                    for key in removed {
                        let _ = app.emit(
                            "settings-external-changed",
                            serde_json::json!({ "key": key, "value": null }),
                        );
                    }
                    if position_changed {
                        apply_window_positions(&app);
                    }
                }
            }

            let _ = CloseHandle(h_event);
            let _ = CloseHandle(dir_handle);
        }
    });
}

#[cfg(test)]
mod settings_import_tests {
    use super::{read_settings_import, MAX_SETTINGS_IMPORT_BYTES};
    use std::io::{Cursor, Read};

    #[test]
    fn accepts_utf8_settings_at_the_size_limit() {
        let mut content = String::from("{\"bloom-weather-city\":\"Montréal\"}");
        content.extend(std::iter::repeat_n(
            ' ',
            MAX_SETTINGS_IMPORT_BYTES as usize - content.len(),
        ));
        assert_eq!(read_settings_import(content.as_bytes()).unwrap(), content);
    }

    #[test]
    fn rejects_oversized_input_without_reading_the_rest() {
        let mut reader = Cursor::new(vec![b' '; MAX_SETTINGS_IMPORT_BYTES as usize + 100]);
        let error = read_settings_import(&mut reader).unwrap_err();
        assert!(error.contains("1 MiB"));
        assert_eq!(reader.position(), MAX_SETTINGS_IMPORT_BYTES + 1);
    }

    #[test]
    fn rejects_invalid_utf8_and_read_errors() {
        assert!(read_settings_import(&[0xff][..])
            .unwrap_err()
            .contains("UTF-8"));
        struct FailedReader;
        impl Read for FailedReader {
            fn read(&mut self, _: &mut [u8]) -> std::io::Result<usize> {
                Err(std::io::Error::other("read failed"))
            }
        }
        assert!(read_settings_import(FailedReader)
            .unwrap_err()
            .contains("read failed"));
    }
}

#[cfg(test)]
mod pwa_icon_tests {
    use super::*;

    #[test]
    fn bloom_launch_targets_reuse_the_running_settings_window() {
        let identifier = "com.sehaz.bloom";
        assert!(is_bloom_launch_target(identifier, identifier));
        assert!(is_bloom_launch_target("bloom-settings", identifier));
        assert!(is_bloom_launch_target(
            "C:\\Users\\test\\AppData\\Local\\bloom\\bloom.exe",
            identifier
        ));
        assert!(!is_bloom_launch_target("C:\\Apps\\Discord.exe", identifier));
        assert!(!is_bloom_launch_target("com.other.app", identifier));
    }

    #[test]
    fn aumid_detection() {
        assert!(is_aumid_path("4DF9E0F8.Netflix_mcm4njqhnhss8!Netflix.App"));
        assert!(is_aumid_path("Microsoft.VisualStudioCode"));
        assert!(is_aumid_path(
            "shell:AppsFolder\\4DF9E0F8.Netflix_mcm4njqhnhss8!Netflix.App"
        ));
        assert!(!is_aumid_path("C:\\Windows\\explorer.exe"));
        assert!(!is_aumid_path("msedge.exe"));
        assert!(!is_aumid_path(""));
    }

    #[test]
    fn command_line_arg_parsing() {
        let args = "--profile-directory=\"Profile 1\" --app-id=abcdef --ip-aumid=Package_Pub!App";
        assert_eq!(extract_arg(args, "--app-id="), Some("abcdef".into()));
        assert_eq!(
            extract_arg(args, "--profile-directory="),
            Some("Profile 1".into())
        );
        assert_eq!(
            extract_arg(args, "--ip-aumid="),
            Some("Package_Pub!App".into())
        );
        assert_eq!(extract_arg(args, "--missing="), None);
        assert_eq!(
            extract_arg(
                "shell:AppsFolder\\Microsoft.WindowsCalculator_8wekyb3d8bbwe!App",
                "shell:AppsFolder\\"
            ),
            Some("Microsoft.WindowsCalculator_8wekyb3d8bbwe!App".into())
        );
    }

    #[test]
    fn package_family_from_paths() {
        assert_eq!(
            package_family_from_windows_apps_path("C:\\Program Files\\WindowsApps\\5319275A.WhatsAppDesktop_2.2634.101.0_x64__cv1g1gvanyjgm\\WhatsApp.Root.exe").as_deref(),
            Some("5319275A.WhatsAppDesktop_cv1g1gvanyjgm")
        );
        assert_eq!(
            package_family_from_windows_apps_path("C:\\Windows\\explorer.exe"),
            None
        );
        assert_eq!(
            package_family_from_windows_apps_path("C:\\Program Files\\App\\app.exe"),
            None
        );
    }

    #[test]
    fn browser_web_app_ids_from_aumids() {
        assert_eq!(
            browser_web_app_id_from_aumid("Chrome.edhbnieanoeijlkpgkminebadpibapgm").as_deref(),
            Some("edhbnieanoeijlkpgkminebadpibapgm")
        );
        assert_eq!(
            browser_web_app_id_from_aumid("Chrome._crx_edhbnieanoeijlkpgkminebadpibapgm")
                .as_deref(),
            Some("edhbnieanoeijlkpgkminebadpibapgm")
        );
        assert_eq!(
            browser_web_app_id_from_aumid("4DF9E0F8.Netflix_mcm4njqhnhss8!Netflix.App"),
            None
        );
        assert_eq!(browser_web_app_id_from_aumid("MSEdge"), None);
    }

    #[test]
    fn browser_pwa_aumid_detection() {
        assert!(is_browser_pwa_aumid(
            "Chrome.edhbnieanoeijlkpgkminebadpibapgm"
        ));
        assert!(is_browser_pwa_aumid(
            "Brave._crx_edhbnieanoeijlkpgkminebadpibapgm"
        ));
        assert!(is_browser_pwa_aumid(
            "Brave._crx_agimnkijcamfeangaknmldooml"
        ));
        assert!(is_browser_pwa_aumid(
            "4DF9E0F8.Netflix_mcm4njqhnhss8!Netflix.App"
        ));
        assert!(!is_browser_pwa_aumid("MSEdge"));
        assert!(!is_browser_pwa_aumid("Chrome"));
        assert!(!is_browser_pwa_aumid("Brave"));
    }

    #[test]
    fn image_size_scoring_prefers_larger_dimensions() {
        use std::path::Path;
        assert!(
            image_size_score(Path::new("C:\\x\\Icons\\256.png"))
                > image_size_score(Path::new("C:\\x\\Icons\\64.png"))
        );
        assert!(
            image_size_score(Path::new("C:\\x\\512x512.png"))
                > image_size_score(Path::new("C:\\x\\192x192.png"))
        );
        assert_eq!(image_size_score(Path::new("C:\\x\\icon.png")), 0);
    }

    #[test]
    fn pwa_shortcut_matching() {
        let app = AppInfo {
            name: "YouTube".into(),
            path: "C:\\Users\\x\\Start Menu\\Programs\\YouTube.lnk".into(),
            icon: None,
            is_running: false,
            hwnd: None,
            executable: Some("brave.exe".into()),
            all_hwnds: None,
            ..Default::default()
        };
        assert!(is_pwa_shortcut_for(&app, "youtube", "brave.exe"));
        assert!(is_pwa_shortcut_for(&app, "YouTube", "BRAVE.EXE"));
        assert!(!is_pwa_shortcut_for(&app, "YouTube", "msedge.exe"));
        assert!(!is_pwa_shortcut_for(&app, "YouTube Music", "brave.exe"));
    }

    #[test]
    fn pwa_launch_target_resolution() {
        // Non-browser paths and missing titles never resolve through the cache.
        assert_eq!(
            pwa_launch_target("C:\\Windows\\notepad.exe", Some("Notepad")),
            None
        );
        assert_eq!(
            pwa_launch_target(
                "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
                None
            ),
            None
        );
        assert_eq!(
            pwa_launch_target(
                "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
                Some("   ")
            ),
            None
        );

        // With the installed-apps cache populated, a running PWA resolves to its
        // Start Menu shortcut and a same-titled app under another browser does not.
        let _ = INSTALLED_APPS_CACHE.set(std::sync::Mutex::new(vec![
            AppInfo {
                name: "YouTube".into(),
                path: "C:\\Start Menu\\YouTube.lnk".into(),
                icon: None,
                is_running: false,
                hwnd: None,
                executable: Some("brave.exe".into()),
                all_hwnds: None,
                ..Default::default()
            },
            AppInfo {
                name: "Netflix".into(),
                path: "C:\\Start Menu\\Netflix.lnk".into(),
                icon: None,
                is_running: false,
                hwnd: None,
                executable: Some("msedge.exe".into()),
                all_hwnds: None,
                ..Default::default()
            },
        ]));
        assert_eq!(
            pwa_launch_target(
                "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
                Some("YouTube")
            ),
            Some("C:\\Start Menu\\YouTube.lnk".into())
        );
        assert_eq!(
            pwa_launch_target(
                "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
                Some("YouTube")
            ),
            None
        );
        assert_eq!(
            pwa_launch_target(
                "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
                Some("Netflix")
            ),
            Some("C:\\Start Menu\\Netflix.lnk".into())
        );
    }
}

#[tauri::command]
pub async fn get_tray_apps() -> Vec<crate::tray::TrayApp> {
    tauri::async_runtime::spawn_blocking(crate::tray::enumerate)
        .await
        .unwrap_or_default()
}

#[tauri::command]
pub async fn show_tray_context_menu(tray_id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || crate::tray::interact(&tray_id, true))
        .await
        .map_err(|e| e.to_string())?
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SystemAction {
    TaskManager,
    DiskManagement,
    DeviceManager,
    ComputerManagement,
    Settings,
    TaskbarSettings,
    InstalledApps,
    PowerOptions,
    NetworkConnections,
}

#[tauri::command]
pub async fn open_system_action(action: SystemAction) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let mut directory = [0u16; 32768];
        let length =
            windows::Win32::System::SystemInformation::GetSystemDirectoryW(Some(&mut directory));
        if length == 0 || length as usize >= directory.len() {
            return Err("Windows system directory is unavailable.".into());
        }
        let system = String::from_utf16_lossy(&directory[..length as usize]);
        let (file, args) = match action {
            SystemAction::TaskManager => (format!("{system}\\Taskmgr.exe"), String::new()),
            SystemAction::DiskManagement => (
                format!("{system}\\mmc.exe"),
                format!("\"{system}\\diskmgmt.msc\""),
            ),
            SystemAction::DeviceManager => (
                format!("{system}\\mmc.exe"),
                format!("\"{system}\\devmgmt.msc\""),
            ),
            SystemAction::ComputerManagement => (
                format!("{system}\\mmc.exe"),
                format!("\"{system}\\compmgmt.msc\""),
            ),
            SystemAction::Settings => ("ms-settings:".into(), String::new()),
            SystemAction::TaskbarSettings => ("ms-settings:taskbar".into(), String::new()),
            SystemAction::InstalledApps => ("ms-settings:appsfeatures".into(), String::new()),
            SystemAction::PowerOptions => ("ms-settings:powersleep".into(), String::new()),
            SystemAction::NetworkConnections => ("ms-settings:network".into(), String::new()),
        };
        let file: Vec<u16> = file.encode_utf16().chain(Some(0)).collect();
        let args: Vec<u16> = args.encode_utf16().chain(Some(0)).collect();
        let result = ShellExecuteW(
            None,
            windows::core::w!("open"),
            windows::core::PCWSTR(file.as_ptr()),
            windows::core::PCWSTR(args.as_ptr()),
            windows::core::PCWSTR::null(),
            SW_SHOWNORMAL,
        );
        if result.0 as usize <= 32 {
            Err("Windows could not open this system tool.".into())
        } else {
            Ok(())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn activate_tray_icon(tray_id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || crate::tray::interact(&tray_id, false))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn open_control_panel() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| unsafe {
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let result = ShellExecuteW(
            None,
            windows::core::w!("open"),
            windows::core::w!("control.exe"),
            windows::core::PCWSTR::null(),
            windows::core::PCWSTR::null(),
            SW_SHOWNORMAL,
        );
        if result.0 as usize <= 32 {
            Err("Could not open Control Panel".into())
        } else {
            Ok(())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn open_this_pc() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| unsafe {
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let result = ShellExecuteW(
            None,
            windows::core::w!("open"),
            windows::core::w!("explorer.exe"),
            windows::core::w!("shell:MyComputerFolder"),
            windows::core::PCWSTR::null(),
            SW_SHOWNORMAL,
        );
        if result.0 as usize <= 32 {
            Err("Could not open This PC".into())
        } else {
            Ok(())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn open_shell_folder(folder: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let shell_arg = match folder.as_str() {
            "users" => windows::core::w!("shell:UsersFilesFolder"),
            "downloads" => windows::core::w!("shell:Downloads"),
            "documents" => windows::core::w!("shell:Personal"),
            "music" => windows::core::w!("shell:My Music"),
            "video" | "videos" => windows::core::w!("shell:My Video"),
            "thispc" | "this-pc" => windows::core::w!("shell:MyComputerFolder"),
            _ => windows::core::w!("shell:MyComputerFolder"),
        };
        let result = ShellExecuteW(
            None,
            windows::core::w!("open"),
            windows::core::w!("explorer.exe"),
            shell_arg,
            windows::core::PCWSTR::null(),
            SW_SHOWNORMAL,
        );
        if result.0 as usize <= 32 {
            Err(format!("Could not open folder: {}", folder))
        } else {
            Ok(())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn system_power_action(action: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        match action.as_str() {
            "sleep" => {
                use windows::Win32::UI::Shell::ShellExecuteW;
                use windows::Win32::UI::WindowsAndMessaging::SW_HIDE;
                let _ = ShellExecuteW(
                    None,
                    windows::core::w!("open"),
                    windows::core::w!("rundll32.exe"),
                    windows::core::w!("powrprof.dll,SetSuspendState 0,1,0"),
                    windows::core::PCWSTR::null(),
                    SW_HIDE,
                );
                Ok(())
            }
            "restart" => {
                let _ = std::process::Command::new("shutdown.exe")
                    .args(["/r", "/t", "0"])
                    .spawn();
                Ok(())
            }
            "poweroff" => {
                let _ = std::process::Command::new("shutdown.exe")
                    .args(["/s", "/t", "0"])
                    .spawn();
                Ok(())
            }
            _ => Err("Unknown power action".into()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn switch_virtual_desktop(direction: i32) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_CONTROL,
            VK_LEFT, VK_LWIN, VK_RIGHT,
        };

        let target_arrow = if direction < 0 { VK_LEFT } else { VK_RIGHT };
        let count = direction.abs().max(1);

        for _ in 0..count {
            let press = |vk: VIRTUAL_KEY, up: bool| INPUT {
                r#type: windows::Win32::UI::Input::KeyboardAndMouse::INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: if up { KEYEVENTF_KEYUP } else { Default::default() },
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            };

            let inputs = [
                press(VK_LWIN, false),
                press(VK_CONTROL, false),
                press(target_arrow, false),
                press(target_arrow, true),
                press(VK_CONTROL, true),
                press(VK_LWIN, true),
            ];

            SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
            std::thread::sleep(std::time::Duration::from_millis(60));
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct PowerPreset {
    pub guid: String,
    pub name: String,
    pub is_active: bool,
}

#[tauri::command]
pub async fn get_power_presets() -> Result<Vec<PowerPreset>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;

        let output = std::process::Command::new("powercfg.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .arg("/list")
            .output()
            .map_err(|e| e.to_string())?;

        let text = String::from_utf8_lossy(&output.stdout);
        let mut list = Vec::new();

        for line in text.lines() {
            if let Some(idx) = line.find("GUID:") {
                let rest = line[idx + 5..].trim();
                let parts: Vec<&str> = rest.split_whitespace().collect();
                if let Some(guid) = parts.first() {
                    let is_active = line.contains('*');
                    let name = if let (Some(s), Some(e)) = (line.find('('), line.find(')')) {
                        if s < e {
                            line[s + 1..e].trim().to_string()
                        } else {
                            "Power Scheme".to_string()
                        }
                    } else {
                        "Power Scheme".to_string()
                    };
                    list.push(PowerPreset {
                        guid: guid.to_string(),
                        name,
                        is_active,
                    });
                }
            }
        }
        Ok(list)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn set_power_preset(guid: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;

        let _ = std::process::Command::new("powercfg.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["/setactive", &guid])
            .output();
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

static LAST_NON_BLOOM_INFO: std::sync::Mutex<Option<ForegroundWindowInfo>> = std::sync::Mutex::new(None);

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct ForegroundWindowInfo {
    pub name: String,
    pub hwnd: isize,
}

#[tauri::command]
pub async fn get_foreground_window_info() -> Result<ForegroundWindowInfo, String> {
    tauri::async_runtime::spawn_blocking(|| unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{
            GetAncestor, GetClassNameA, GetForegroundWindow, GetWindowTextW,
            GetWindowThreadProcessId, GA_ROOTOWNER,
        };
        use windows::Win32::System::Threading::{
            OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
            PROCESS_QUERY_LIMITED_INFORMATION,
        };
        use windows::Win32::Foundation::CloseHandle;

        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() {
            if let Ok(guard) = LAST_NON_BLOOM_INFO.lock() {
                if let Some(ref last) = *guard {
                    return Ok(last.clone());
                }
            }
            return Ok(ForegroundWindowInfo {
                name: "Desktop".into(),
                hwnd: 0,
            });
        }

        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == std::process::id() {
            // User is interacting with Bloom (dock, popovers, settings).
            // Retain the active app so focus indicators do not clear.
            if let Ok(guard) = LAST_NON_BLOOM_INFO.lock() {
                if let Some(ref last) = *guard {
                    return Ok(last.clone());
                }
            }
            return Ok(ForegroundWindowInfo {
                name: "Desktop".into(),
                hwnd: 0,
            });
        }

        let root_hwnd = GetAncestor(hwnd, GA_ROOTOWNER);
        let target_hwnd = if !root_hwnd.0.is_null() { root_hwnd } else { hwnd };

        let mut class_name = [0u8; 256];
        let class_len = GetClassNameA(target_hwnd, &mut class_name);
        let class_str = std::str::from_utf8(&class_name[..class_len as usize]).unwrap_or("");

        // Check if desktop shell
        if class_str == "Progman" || class_str == "WorkerW" || class_str == "Shell_TrayWnd" {
            let info = ForegroundWindowInfo {
                name: "Desktop".into(),
                hwnd: target_hwnd.0 as isize,
            };
            if let Ok(mut guard) = LAST_NON_BLOOM_INFO.lock() {
                *guard = Some(info.clone());
            }
            return Ok(info);
        }

        let mut text = [0u16; 512];
        let len = GetWindowTextW(target_hwnd, &mut text);
        let title = if len > 0 {
            String::from_utf16_lossy(&text[..len as usize])
        } else {
            String::new()
        };

        let mut app_name = String::new();

        if let Ok(process_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut path_buf = [0u16; 1024];
            let mut path_len = path_buf.len() as u32;
            if QueryFullProcessImageNameW(
                process_handle,
                PROCESS_NAME_WIN32,
                windows::core::PWSTR(path_buf.as_mut_ptr()),
                &mut path_len,
            )
            .is_ok()
            {
                let path = String::from_utf16_lossy(&path_buf[..path_len as usize]);
                let lowercase_path = path.to_lowercase();

                let is_explorer_window = class_str == "CabinetWClass"
                    || class_str == "ExploreWClass"
                    || (class_str == "#32770"
                        && crate::services::dialog_has_tab_control(target_hwnd));

                if lowercase_path.ends_with("explorer.exe") {
                    if is_explorer_window {
                        app_name = "File Explorer".to_string();
                    } else {
                        app_name = "Desktop".to_string();
                    }
                } else {
                    let is_uwp_frame = class_str == "ApplicationFrameWindow";
                    let is_browser_host = lowercase_path.contains("msedge.exe")
                        || lowercase_path.contains("chrome.exe")
                        || lowercase_path.contains("brave.exe");

                    let window_aumid = if is_uwp_frame
                        || lowercase_path.contains("\\windowsapps\\")
                        || is_browser_host
                    {
                        crate::utils::get_window_app_user_model_id(target_hwnd)
                    } else {
                        None
                    };

                    let is_browser_pwa = is_browser_host
                        && window_aumid
                            .as_deref()
                            .is_some_and(crate::commands::is_browser_pwa_aumid);

                    if ((is_browser_host && (is_browser_pwa || window_aumid.is_none()))
                        || class_str == "ApplicationFrameWindow")
                        && !title.is_empty()
                    {
                        app_name = title
                            .split(" - ")
                            .next()
                            .map(|s| s.trim())
                            .unwrap_or(&title)
                            .to_string();
                    }

                    if app_name.is_empty() {
                        let candidate = crate::commands::app_display_name(
                            &path,
                            window_aumid.as_deref(),
                        );
                        if !candidate.is_empty() && candidate != "Application Frame Host" {
                            app_name = candidate;
                        }
                    }
                }
            }
            let _ = CloseHandle(process_handle);
        }

        if app_name.is_empty() {
            if !title.is_empty() {
                app_name = title;
            } else {
                app_name = "Desktop".to_string();
            }
        }

        let info = ForegroundWindowInfo {
            name: app_name,
            hwnd: target_hwnd.0 as isize,
        };

        if let Ok(mut guard) = LAST_NON_BLOOM_INFO.lock() {
            *guard = Some(info.clone());
        }

        Ok(info)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn get_foreground_app_name() -> Result<String, String> {
    get_foreground_window_info().await.map(|info| info.name)
}

#[tauri::command]
pub async fn get_virtual_desktops() -> Result<Vec<VirtualDesktopInfo>, String> {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::core::PCWSTR;
        use windows::Win32::System::Registry::{
            RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
            REG_BINARY, REG_SZ, REG_VALUE_TYPE,
        };

        let subkey = windows::core::w!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VirtualDesktops");
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, subkey, Some(0), KEY_READ, &mut hkey).is_err() {
            return Ok(vec![VirtualDesktopInfo {
                id: 0,
                name: "Workspace 1".into(),
                is_active: true,
                wallpaper: None,
            }]);
        }

        let query_raw = |key: HKEY, val_name: &str, expected: REG_VALUE_TYPE| -> Option<Vec<u8>> {
            let wide_name: Vec<u16> = val_name.encode_utf16().chain(Some(0)).collect();
            let mut kind = REG_VALUE_TYPE::default();
            let mut size = 0u32;
            let _ = RegQueryValueExW(key, PCWSTR(wide_name.as_ptr()), None, Some(&mut kind), None, Some(&mut size));
            if kind != expected || size == 0 || size > 65536 {
                return None;
            }
            let mut buf = vec![0u8; size as usize];
            if RegQueryValueExW(key, PCWSTR(wide_name.as_ptr()), None, Some(&mut kind), Some(buf.as_mut_ptr()), Some(&mut size)).is_ok() {
                buf.truncate(size as usize);
                Some(buf)
            } else {
                None
            }
        };

        let query_string = |key: HKEY, val_name: &str| -> Option<String> {
            let bytes = query_raw(key, val_name, REG_SZ)?;
            let chars: Vec<u16> = bytes
                .chunks_exact(2)
                .map(|b| u16::from_le_bytes([b[0], b[1]]))
                .take_while(|c| *c != 0)
                .collect();
            String::from_utf16(&chars).ok()
        };

        let current_guid = query_raw(hkey, "CurrentVirtualDesktop", REG_BINARY);
        let ids_raw = query_raw(hkey, "VirtualDesktopIDs", REG_BINARY);

        let mut list = Vec::new();

        if let Some(ids) = ids_raw {
            let chunk_count = ids.len() / 16;
            for i in 0..chunk_count {
                let chunk = &ids[i * 16..(i + 1) * 16];
                let is_active = current_guid.as_ref().map_or(i == 0, |cur| cur.as_slice() == chunk);

                let d1 = u32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]);
                let d2 = u16::from_le_bytes([chunk[4], chunk[5]]);
                let d3 = u16::from_le_bytes([chunk[6], chunk[7]]);
                let guid_str = format!(
                    "{{{:08X}-{:04X}-{:04X}-{:02X}{:02X}-{:02X}{:02X}{:02X}{:02X}{:02X}{:02X}}}",
                    d1, d2, d3,
                    chunk[8], chunk[9],
                    chunk[10], chunk[11], chunk[12], chunk[13], chunk[14], chunk[15]
                );

                let desktop_path = format!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VirtualDesktops\\Desktops\\{}", guid_str);
                let wide_path: Vec<u16> = desktop_path.encode_utf16().chain(Some(0)).collect();
                let mut dkey = HKEY::default();
                let mut name = None;
                let mut wallpaper = None;
                if RegOpenKeyExW(HKEY_CURRENT_USER, PCWSTR(wide_path.as_ptr()), Some(0), KEY_READ, &mut dkey).is_ok() {
                    name = query_string(dkey, "Name");
                    wallpaper = query_string(dkey, "Wallpaper");
                    let _ = RegCloseKey(dkey);
                }

                let final_name = name.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| format!("Workspace {}", i + 1));
                list.push(VirtualDesktopInfo {
                    id: i,
                    name: final_name,
                    is_active,
                    wallpaper,
                });
            }
        }

        let _ = RegCloseKey(hkey);

        if list.is_empty() {
            list.push(VirtualDesktopInfo {
                id: 0,
                name: "Workspace 1".into(),
                is_active: true,
                wallpaper: None,
            });
        }

        Ok(list)
    })
    .await
    .map_err(|e| e.to_string())?
}

static BROWSER_PROFILE_ICON_CACHE: std::sync::OnceLock<std::sync::Mutex<HashMap<String, String>>> =
    std::sync::OnceLock::new();

fn get_cached_browser_profile_icon(image_path: &str) -> Option<String> {
    let cache = BROWSER_PROFILE_ICON_CACHE.get_or_init(|| std::sync::Mutex::new(HashMap::new()));
    if let Ok(guard) = cache.lock() {
        if let Some(b64) = guard.get(image_path) {
            return Some(b64.clone());
        }
    }

    let b64 = crate::utils::image_file_to_base64(image_path)?;
    if let Ok(mut guard) = cache.lock() {
        guard.insert(image_path.to_string(), b64.clone());
    }
    Some(b64)
}

static LOCAL_STATE_CACHE: std::sync::OnceLock<
    std::sync::Mutex<HashMap<std::path::PathBuf, (std::time::SystemTime, serde_json::Value)>>,
> = std::sync::OnceLock::new();

fn get_profile_metadata_from_local_state(
    user_data_dir: &std::path::Path,
    profile_dir_name: &str,
) -> (Option<String>, Option<String>) {
    let local_state_path = user_data_dir.join("Local State");
    let mtime = std::fs::metadata(&local_state_path)
        .and_then(|m| m.modified())
        .unwrap_or(std::time::UNIX_EPOCH);

    let cache = LOCAL_STATE_CACHE.get_or_init(|| std::sync::Mutex::new(HashMap::new()));
    let json_val = {
        let guard = cache.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((cached_time, val)) = guard.get(&local_state_path) {
            if *cached_time == mtime {
                Some(val.clone())
            } else {
                None
            }
        } else {
            None
        }
    };

    let json = match json_val {
        Some(v) => v,
        None => {
            let content = match std::fs::read_to_string(&local_state_path) {
                Ok(c) => c,
                Err(_) => return (None, None),
            };
            let parsed: serde_json::Value = match serde_json::from_str(&content) {
                Ok(v) => v,
                Err(_) => return (None, None),
            };
            if let Ok(mut guard) = cache.lock() {
                guard.insert(local_state_path, (mtime, parsed.clone()));
            }
            parsed
        }
    };

    let profile_entry = match json
        .get("profile")
        .and_then(|p| p.get("info_cache"))
        .and_then(|c| c.get(profile_dir_name))
    {
        Some(e) => e,
        None => return (None, None),
    };

    let display_name = profile_entry
        .get("name")
        .and_then(|v| v.as_str())
        .map(ToString::to_string);
    let pic_name = profile_entry
        .get("gaia_picture_file_name")
        .and_then(|v| v.as_str())
        .map(ToString::to_string);

    (display_name, pic_name)
}

fn resolve_profile_dir_from_props(
    user_data_dir: &std::path::Path,
    relaunch_cmd: Option<&str>,
    relaunch_icon: Option<&str>,
    window_aumid: Option<&str>,
    brand_prefix: &str,
) -> Option<String> {
    // 1. Try parsing --profile-directory= from relaunch_cmd
    if let Some(cmd) = relaunch_cmd {
        if let Some(prof) = extract_arg(cmd, "--profile-directory=") {
            if user_data_dir.join(&prof).is_dir() {
                return Some(prof);
            }
        }
    }

    // 2. Try parsing profile dir from relaunch_icon
    // e.g. "C:\...\User Data\Profile 1\Google Profile.ico,0"
    if let Some(icon_raw) = relaunch_icon {
        let icon_clean = icon_raw.split(',').next().unwrap_or(icon_raw).trim().trim_matches('"');
        if let Some(parent) = std::path::Path::new(icon_clean).parent() {
            if let Some(name) = parent.file_name().and_then(|n| n.to_str()) {
                if user_data_dir.join(name).is_dir() {
                    return Some(name.to_string());
                }
            }
        }
    }

    // 3. Try parsing from AUMID (e.g. "Chrome.UserDataProfile14")
    if let Some(aumid) = window_aumid {
        if aumid.eq_ignore_ascii_case(brand_prefix)
            || (brand_prefix == "Chrome" && aumid.eq_ignore_ascii_case("Google.Chrome"))
        {
            return Some("Default".to_string());
        }

        let prefix_with_dot = format!("{}.", brand_prefix);
        let alt_prefix_with_dot = if brand_prefix == "Chrome" { Some("Google.Chrome.") } else { None };

        let suffix_opt = aumid.strip_prefix(&prefix_with_dot)
            .or_else(|| alt_prefix_with_dot.and_then(|alt| aumid.strip_prefix(alt)));

        if let Some(suffix) = suffix_opt {
            if let Ok(entries) = std::fs::read_dir(user_data_dir) {
                for entry in entries.flatten() {
                    if let Ok(file_type) = entry.file_type() {
                        if file_type.is_dir() {
                            let name = entry.file_name().to_string_lossy().to_string();
                            let sanitized: String = format!("UserData{}", name)
                                .chars()
                                .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
                                .collect();
                            if sanitized.eq_ignore_ascii_case(suffix) {
                                return Some(name);
                            }
                        }
                    }
                }
            }
        }
    }

    // 4. Fallback for main browser window
    Some("Default".to_string())
}

fn get_window_app_props(hwnd: HWND) -> (Option<String>, Option<String>, Option<String>, Option<String>) {
    // Returns (relaunch_cmd, relaunch_icon, relaunch_display_name, aumid)
    unsafe {
        use windows::Win32::Foundation::PROPERTYKEY;
        use windows::Win32::System::Com::StructuredStorage::{
            PropVariantClear, PropVariantToStringAlloc,
        };
        use windows::Win32::UI::Shell::PropertiesSystem::{
            IPropertyStore, SHGetPropertyStoreForWindow,
        };

        const PKEY_GUID: windows::core::GUID = windows::core::GUID {
            data1: 0x9F4C2855,
            data2: 0x9F79,
            data3: 0x4B39,
            data4: [0xA8, 0xD0, 0xE1, 0xD4, 0x2D, 0xE1, 0xD5, 0xF3],
        };

        let read_prop = |store: &IPropertyStore, pid: u32| -> Option<String> {
            let key = PROPERTYKEY {
                fmtid: PKEY_GUID,
                pid,
            };
            let mut prop = store.GetValue(&key).ok()?;
            let result = PropVariantToStringAlloc(&prop)
                .ok()
                .map(|pwstr| String::from_utf16_lossy(pwstr.as_wide()).trim().to_string());
            let _ = PropVariantClear(&mut prop);
            result.filter(|s| !s.is_empty())
        };

        let Ok(store) = SHGetPropertyStoreForWindow(hwnd) else {
            return (None, None, None, None);
        };

        (
            read_prop(&store, 2),
            read_prop(&store, 3),
            read_prop(&store, 4),
            read_prop(&store, 5),
        )
    }
}

pub(crate) fn get_browser_profile_info(
    hwnd: HWND,
    lowercase_path: &str,
    window_aumid: Option<&str>,
) -> (Option<String>, Option<String>, Option<String>) {
    let local = match std::env::var("LOCALAPPDATA") {
        Ok(v) => v,
        Err(_) => return (None, None, None),
    };

    let (user_data_path, brand_prefix, default_pic_name, default_ico_name) =
        if lowercase_path.contains("chrome.exe") {
            (
                format!("{}\\Google\\Chrome\\User Data", local),
                "Chrome",
                "Google Profile Picture.png",
                "Google Profile.ico",
            )
        } else if lowercase_path.contains("msedge.exe") {
            (
                format!("{}\\Microsoft\\Edge\\User Data", local),
                "MSEdge",
                "Edge Profile Picture.png",
                "Edge Profile.ico",
            )
        } else if lowercase_path.contains("brave.exe") {
            (
                format!("{}\\BraveSoftware\\Brave-Browser\\User Data", local),
                "Brave",
                "Brave Profile Picture.png",
                "Brave Profile.ico",
            )
        } else {
            return (None, None, None);
        };

    let user_data_dir = std::path::Path::new(&user_data_path);
    if !user_data_dir.is_dir() {
        return (None, None, None);
    }

    let (relaunch_cmd, relaunch_icon, relaunch_display_name, store_aumid) = get_window_app_props(hwnd);
    let effective_aumid = window_aumid.or(store_aumid.as_deref());

    let profile_dir = resolve_profile_dir_from_props(
        user_data_dir,
        relaunch_cmd.as_deref(),
        relaunch_icon.as_deref(),
        effective_aumid,
        brand_prefix,
    );
    let target_dir = profile_dir.as_deref().unwrap_or("Default");

    let profile_folder = user_data_dir.join(target_dir);
    if !profile_folder.is_dir() {
        return (None, None, None);
    }

    let (mut display_name, gaia_pic_name) = get_profile_metadata_from_local_state(user_data_dir, target_dir);
    if display_name.is_none() {
        display_name = relaunch_display_name;
    }

    let mut icon_path = None;
    if let Some(ref pic) = gaia_pic_name {
        let p = profile_folder.join(pic);
        if p.is_file() {
            icon_path = Some(p);
        }
    }
    if icon_path.is_none() {
        let p = profile_folder.join(default_pic_name);
        if p.is_file() {
            icon_path = Some(p);
        }
    }
    if icon_path.is_none() {
        let p = profile_folder.join(default_ico_name);
        if p.is_file() {
            icon_path = Some(p);
        }
    }

    let icon_base64 = icon_path.and_then(|p| {
        let p_str = p.to_string_lossy();
        get_cached_browser_profile_icon(&p_str)
    });

    (icon_base64, display_name, Some(target_dir.to_string()))
}

struct RawAltTabWindow {
    hwnd: isize,
    title: String,
    app_name: String,
    path: String,
    profile_icon: Option<String>,
    profile_name: Option<String>,
}

unsafe extern "system" fn enum_alttab_windows_proc(hwnd: HWND, lparam: LPARAM) -> windows::core::BOOL {
    use std::path::Path;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, GWL_EXSTYLE,
        WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
    };

    let list = &mut *(lparam.0 as *mut Vec<RawAltTabWindow>);

    if !IsWindowVisible(hwnd).as_bool() {
        return true.into();
    }

    // DWM cloaked check (filters out other virtual desktops and suspended UWP apps)
    {
        let mut cloaked = 0u32;
        let size = std::mem::size_of::<u32>() as u32;
        if windows::Win32::Graphics::Dwm::DwmGetWindowAttribute(
            hwnd,
            windows::Win32::Graphics::Dwm::DWMWA_CLOAKED,
            &mut cloaked as *mut _ as *mut _,
            size,
        )
        .is_ok()
            && cloaked != 0
        {
            return true.into();
        }
    }

    let mut text = [0u16; 512];
    let len = GetWindowTextW(hwnd, &mut text);
    if len == 0 {
        return true.into();
    }
    let title = String::from_utf16_lossy(&text[..len as usize]);

    let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
    if (ex_style & WS_EX_TOOLWINDOW.0) != 0 && (ex_style & WS_EX_APPWINDOW.0) == 0 {
        return true.into();
    }

    if (ex_style & WS_EX_APPWINDOW.0) == 0 && crate::services::has_visible_owner(hwnd) {
        return true.into();
    }

    if title == "Program Manager" || title == "Bloom" || title == "Bloom Dock" || title == "Overlay" {
        return true.into();
    }

    let mut process_id = 0u32;
    GetWindowThreadProcessId(hwnd, Some(&mut process_id));
    if process_id == std::process::id() {
        return true.into();
    }

    if let Ok(process_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process_id) {
        let mut path_buf = [0u16; 1024];
        let mut path_len = path_buf.len() as u32;
        if QueryFullProcessImageNameW(
            process_handle,
            PROCESS_NAME_WIN32,
            windows::core::PWSTR(path_buf.as_mut_ptr()),
            &mut path_len,
        )
        .is_ok()
        {
            let path = String::from_utf16_lossy(&path_buf[..path_len as usize]);
            let lowercase_path = path.to_lowercase();

            let mut class_name = [0u8; 256];
            let class_len = windows::Win32::UI::WindowsAndMessaging::GetClassNameA(hwnd, &mut class_name);
            let window_class = std::str::from_utf8(&class_name[..class_len as usize]).unwrap_or("");

            let is_explorer_window = window_class == "CabinetWClass"
                || window_class == "ExploreWClass"
                || (window_class == "#32770" && crate::services::dialog_has_tab_control(hwnd));

            if (lowercase_path.contains("bloom.exe") && title != "Settings")
                || lowercase_path.contains("conhost.exe")
                || (lowercase_path.contains("explorer.exe") && !is_explorer_window)
                || lowercase_path.contains("shellexperiencehost.exe")
                || lowercase_path.contains("searchhost.exe")
                || lowercase_path.contains("startmenuexperiencehost.exe")
                || lowercase_path.contains("textinputhost.exe")
                || (lowercase_path.contains("applicationframehost.exe") && window_class != "ApplicationFrameWindow")
            {
                let _ = CloseHandle(process_handle);
                return true.into();
            }

            let name = Path::new(&path)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or(&title)
                .replace(".exe", "");

            let is_uwp_core_window = window_class == "Windows.UI.Core.CoreWindow";
            let is_uwp_frame = window_class == "ApplicationFrameWindow";
            let is_browser_host = lowercase_path.contains("msedge.exe")
                || lowercase_path.contains("chrome.exe")
                || lowercase_path.contains("brave.exe");

            let window_aumid = if is_uwp_frame || lowercase_path.contains("\\windowsapps\\") || is_browser_host {
                crate::utils::get_window_app_user_model_id(hwnd)
            } else {
                None
            };
            let is_browser_pwa = is_browser_host
                && window_aumid.as_deref().is_some_and(crate::commands::is_browser_pwa_aumid);

            let app_name = if ((is_browser_host && (is_browser_pwa || window_aumid.is_none()))
                || name == "ApplicationFrameHost"
                || name == "SystemSettings")
                && !title.is_empty()
            {
                title
                    .split(" - ")
                    .next()
                    .map(|s| s.trim())
                    .unwrap_or(&title)
                    .to_string()
            } else if name == "explorer" && title.is_empty() {
                "File Explorer".to_string()
            } else {
                crate::commands::app_display_name(&path, window_aumid.as_deref())
            };

            let path_for_icon = if is_uwp_frame || lowercase_path.contains("\\windowsapps\\") || is_browser_host {
                match window_aumid {
                    Some(ref aumid) if aumid.contains('!') => aumid.clone(),
                    _ => path,
                }
            } else {
                path
            };

            let (profile_icon, profile_name, _) = if is_browser_host && !is_browser_pwa {
                get_browser_profile_info(hwnd, &lowercase_path, window_aumid.as_deref())
            } else {
                (None, None, None)
            };

            if !is_uwp_core_window {
                list.push(RawAltTabWindow {
                    hwnd: hwnd.0 as isize,
                    title,
                    app_name,
                    path: path_for_icon,
                    profile_icon,
                    profile_name,
                });
            }
        }
        let _ = CloseHandle(process_handle);
    }

    true.into()
}

#[tauri::command]
pub async fn get_alttab_windows(_app: AppHandle) -> Vec<crate::types::AltTabWindowInfo> {
    tauri::async_runtime::spawn_blocking(move || {
        use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
        let com_initialized = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() };

        let mut raw_windows: Vec<RawAltTabWindow> = Vec::new();
        unsafe {
            let _ = EnumWindows(
                Some(enum_alttab_windows_proc),
                LPARAM(&mut raw_windows as *mut Vec<RawAltTabWindow> as isize),
            );
        }

        if com_initialized {
            unsafe {
                CoUninitialize();
            }
        }

        // Count instances per app
        let mut app_counts: HashMap<String, usize> = HashMap::new();
        for w in &raw_windows {
            *app_counts.entry(w.app_name.clone()).or_insert(0) += 1;
        }

        raw_windows
            .into_iter()
            .map(|w| {
                let count = app_counts.get(&w.app_name).copied().unwrap_or(1);
                crate::types::AltTabWindowInfo {
                    hwnd: w.hwnd,
                    title: w.title,
                    app_name: w.app_name,
                    path: w.path,
                    count,
                    icon: None,
                    profile_icon: w.profile_icon,
                    profile_name: w.profile_name,
                }
            })
            .collect()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
pub async fn switch_to_window(hwnd: isize) -> bool {
    tauri::async_runtime::spawn_blocking(move || unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{
            BringWindowToTop, GetForegroundWindow, IsIconic, IsWindow, IsWindowVisible,
            SetForegroundWindow, ShowWindow, SW_RESTORE, SW_SHOW,
        };
        let hwnd = HWND(hwnd as *mut _);
        if !IsWindow(Some(hwnd)).as_bool() {
            return false;
        }

        if !IsWindowVisible(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_SHOW);
        }
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        }

        let _ = BringWindowToTop(hwnd);
        let _ = SetForegroundWindow(hwnd);

        GetForegroundWindow() == hwnd
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
pub fn set_alttab_active(app: AppHandle, active: bool, pinned: bool) {
    crate::state::ALT_TAB_ACTIVE.store(active, Ordering::SeqCst);
    crate::state::ALT_TAB_PINNED.store(pinned, Ordering::SeqCst);
    if !active {
        crate::state::ALT_TAB_SESSION_SEQ.fetch_add(1, Ordering::SeqCst);
        unpeek_window_sync(&app, Some("alttab"));
    }
    crate::services::set_overlay_ignore_cursor_events(&app, !active);
    if let Some(ov_win) = app.get_webview_window("overlay") {
        if active {
            let _ = ov_win.show();
        }
        if let Ok(ov_hwnd) = ov_win.hwnd() {
            unsafe {
                use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, SetForegroundWindow};
                let fg = GetForegroundWindow();
                if active && pinned && fg != ov_hwnd {
                    if ALT_TAB_PREV_FOREGROUND.load(Ordering::Relaxed) == 0 {
                        ALT_TAB_PREV_FOREGROUND.store(fg.0 as isize, Ordering::Relaxed);
                    }
                    let _ = SetForegroundWindow(ov_hwnd);
                } else if !active {
                    let prev = ALT_TAB_PREV_FOREGROUND.swap(0, Ordering::Relaxed);
                    if fg == ov_hwnd && prev != 0 {
                        let _ = SetForegroundWindow(HWND(prev as *mut _));
                    }
                    crate::utils::re_assert_topmost(ov_hwnd);
                }
            }
        }
    }
}

/// Resolves the valid release or installed Bloom binary for Windows autostart.
/// Never returns a debug binary (which spawns a console CMD window and fails without Vite).
pub fn resolve_bloom_autostart_exe() -> Option<std::path::PathBuf> {
    use std::path::PathBuf;

    // 1. Check installed app in %LOCALAPPDATA%\bloom\bloom.exe
    if let Ok(local_appdata) = std::env::var("LOCALAPPDATA") {
        let p1 = PathBuf::from(&local_appdata).join("bloom").join("bloom.exe");
        if p1.is_file() {
            return Some(p1);
        }
        let p2 = PathBuf::from(&local_appdata)
            .join("Programs")
            .join("bloom")
            .join("bloom.exe");
        if p2.is_file() {
            return Some(p2);
        }
    }

    // 2. Check %PROGRAMFILES%\bloom\bloom.exe
    if let Ok(prog_files) = std::env::var("ProgramFiles") {
        let p = PathBuf::from(&prog_files).join("bloom").join("bloom.exe");
        if p.is_file() {
            return Some(p);
        }
    }

    // 3. Check current running executable
    if let Ok(current) = std::env::current_exe() {
        let path_str = current.to_string_lossy().to_lowercase();
        let is_debug = path_str.contains(r"\target\debug\")
            || path_str.ends_with(r"\debug\bloom.exe")
            || cfg!(debug_assertions);

        if !is_debug {
            if current.is_file() {
                return Some(current);
            }
        } else {
            // If running in debug, check if target\release\bloom.exe exists alongside it
            let release_alongside = current
                .parent()
                .and_then(|p| p.parent())
                .map(|p| p.join("release").join("bloom.exe"));
            if let Some(rel) = release_alongside {
                if rel.is_file() {
                    return Some(rel);
                }
            }
        }
    }

    None
}

fn delete_run_registry_value() -> Result<(), String> {
    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE,
    };

    unsafe {
        let run_key_path = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, run_key_path, Some(0), KEY_SET_VALUE, &mut hkey).is_ok() {
            let _ = RegDeleteValueW(hkey, w!("bloom"));
            let _ = RegCloseKey(hkey);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn is_autostart_enabled() -> Result<bool, String> {
    if let Ok(task) = packaged_startup_task() {
        return task
            .State()
            .map(|state| {
                state == windows::ApplicationModel::StartupTaskState::Enabled
                    || state == windows::ApplicationModel::StartupTaskState::EnabledByPolicy
            })
            .map_err(|e| e.to_string());
    }

    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
        REG_BINARY, REG_SZ, REG_VALUE_TYPE,
    };

    unsafe {
        let run_key_path = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, run_key_path, Some(0), KEY_READ, &mut hkey).is_err() {
            return Ok(false);
        }

        let val_name = w!("bloom");
        let mut kind = REG_VALUE_TYPE::default();
        let mut size = 0u32;
        let query_res = RegQueryValueExW(
            hkey,
            val_name,
            None,
            Some(&mut kind),
            None,
            Some(&mut size),
        );

        if query_res.is_err() || size == 0 {
            let _ = RegCloseKey(hkey);
            return Ok(false);
        }

        let mut buf = vec![0u8; size as usize];
        let query_data = RegQueryValueExW(
            hkey,
            val_name,
            None,
            Some(&mut kind),
            Some(buf.as_mut_ptr()),
            Some(&mut size),
        );
        let _ = RegCloseKey(hkey);

        if query_data.is_err() || kind != REG_SZ {
            return Ok(false);
        }

        let chars: Vec<u16> = buf
            .as_chunks::<2>()
            .0
            .iter()
            .map(|b| u16::from_le_bytes(*b))
            .take_while(|c| *c != 0)
            .collect();
        let command_str = String::from_utf16_lossy(&chars);
        let lower = command_str.to_lowercase();

        // If it points to target\debug\bloom.exe, it is a broken/stale entry
        if lower.contains(r"\target\debug\") || lower.contains(r"\debug\bloom.exe") {
            let _ = delete_run_registry_value();
            return Ok(false);
        }

        // Check StartupApproved\Run to see if user disabled it in Task Manager
        let sa_path = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run");
        let mut sa_key = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, sa_path, Some(0), KEY_READ, &mut sa_key).is_ok() {
            let mut sa_kind = REG_VALUE_TYPE::default();
            let mut sa_size = 0u32;
            if RegQueryValueExW(sa_key, val_name, None, Some(&mut sa_kind), None, Some(&mut sa_size)).is_ok()
                && sa_size >= 1
            {
                let mut sa_buf = vec![0u8; sa_size as usize];
                if RegQueryValueExW(
                    sa_key,
                    val_name,
                    None,
                    Some(&mut sa_kind),
                    Some(sa_buf.as_mut_ptr()),
                    Some(&mut sa_size),
                ).is_ok() && (sa_kind == REG_BINARY) {
                    let _ = RegCloseKey(sa_key);
                    if sa_buf[0] == 0x03 || sa_buf[0] == 0x01 {
                        return Ok(false);
                    }
                    return Ok(true);
                }
            }
            let _ = RegCloseKey(sa_key);
        }

        Ok(true)
    }
}

fn packaged_startup_task() -> windows::core::Result<windows::ApplicationModel::StartupTask> {
    use windows::core::HSTRING;
    use windows::ApplicationModel::StartupTask;

    StartupTask::GetAsync(&HSTRING::from("BloomStartupTask"))?.join()
}

#[tauri::command]
pub fn set_autostart(enabled: bool) -> Result<(), String> {
    if let Ok(task) = packaged_startup_task() {
        if enabled {
            let state = task
                .RequestEnableAsync()
                .and_then(|operation| operation.join())
                .map_err(|e| e.to_string())?;
            if state != windows::ApplicationModel::StartupTaskState::Enabled
                && state != windows::ApplicationModel::StartupTaskState::EnabledByPolicy
            {
                return Err(format!("Windows did not enable the startup task: {state:?}"));
            }
        } else {
            task.Disable().map_err(|e| e.to_string())?;
        }
        let _ = delete_run_registry_value();
        return Ok(());
    }

    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_BINARY, REG_SZ,
    };

    if !enabled {
        return delete_run_registry_value();
    }

    let target_exe = resolve_bloom_autostart_exe().ok_or_else(|| {
        "Cannot enable autostart: no release or installed build of Bloom found. Please install Bloom or build with 'bun run tauri build' first.".to_string()
    })?;

    let exe_command = format!("\"{}\"", target_exe.display());
    let wide_val: Vec<u16> = exe_command.encode_utf16().chain(Some(0)).collect();

    unsafe {
        // 1. Write to HKCU\Software\Microsoft\Windows\CurrentVersion\Run
        let run_key_path = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        let mut hkey = HKEY::default();
        let res = RegOpenKeyExW(HKEY_CURRENT_USER, run_key_path, Some(0), KEY_SET_VALUE, &mut hkey);
        if res.is_err() {
            return Err("Failed to open Windows Run registry key".into());
        }

        let byte_slice = std::slice::from_raw_parts(wide_val.as_ptr() as *const u8, wide_val.len() * 2);
        let set_res = RegSetValueExW(
            hkey,
            w!("bloom"),
            None,
            REG_SZ,
            Some(byte_slice),
        );
        let _ = RegCloseKey(hkey);

        if set_res.is_err() {
            return Err("Failed to write autostart command to Windows registry".into());
        }

        // 2. Write to StartupApproved\Run to mark enabled (byte 0 = 0x02)
        let sa_path = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run");
        let mut sa_key = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, sa_path, Some(0), KEY_SET_VALUE, &mut sa_key).is_ok() {
            let enabled_bytes: [u8; 12] = [0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
            let _ = RegSetValueExW(
                sa_key,
                w!("bloom"),
                None,
                REG_BINARY,
                Some(&enabled_bytes),
            );
            let _ = RegCloseKey(sa_key);
        }
    }

    Ok(())
}

pub fn is_stale_debug_autostart_path(cmd: &str) -> bool {
    let lower = cmd.to_lowercase();
    lower.contains(r"\target\debug\") || lower.contains(r"\debug\bloom.exe")
}

pub fn cleanup_stale_debug_autostart() {
    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
        REG_SZ, REG_VALUE_TYPE,
    };

    unsafe {
        let run_key_path = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, run_key_path, Some(0), KEY_READ, &mut hkey).is_err() {
            return;
        }

        let val_name = w!("bloom");
        let mut kind = REG_VALUE_TYPE::default();
        let mut size = 0u32;
        if RegQueryValueExW(hkey, val_name, None, Some(&mut kind), None, Some(&mut size)).is_err()
            || size == 0
            || kind != REG_SZ
        {
            let _ = RegCloseKey(hkey);
            return;
        }

        let mut buf = vec![0u8; size as usize];
        if RegQueryValueExW(hkey, val_name, None, Some(&mut kind), Some(buf.as_mut_ptr()), Some(&mut size)).is_err() {
            let _ = RegCloseKey(hkey);
            return;
        }
        let _ = RegCloseKey(hkey);

        let chars: Vec<u16> = buf
            .as_chunks::<2>()
            .0
            .iter()
            .map(|b| u16::from_le_bytes(*b))
            .take_while(|c| *c != 0)
            .collect();
        let command_str = String::from_utf16_lossy(&chars);

        if is_stale_debug_autostart_path(&command_str) {
            if resolve_bloom_autostart_exe().is_some() {
                let _ = set_autostart(true);
            } else {
                let _ = delete_run_registry_value();
            }
        }
    }
}

#[cfg(test)]
mod autostart_tests {
    use super::*;

    #[test]
    fn test_identifies_stale_debug_paths() {
        assert!(is_stale_debug_autostart_path(
            r"C:\Users\Salivs\Data\laragon\www\bloom\src-tauri\target\debug\bloom.exe"
        ));
        assert!(is_stale_debug_autostart_path(
            r#""C:\Users\Salivs\Data\laragon\www\bloom\src-tauri\target\debug\bloom.exe""#
        ));
        assert!(is_stale_debug_autostart_path(
            r"C:\Project\src-tauri\debug\bloom.exe"
        ));

        assert!(!is_stale_debug_autostart_path(
            r"C:\Users\Salivs\AppData\Local\bloom\bloom.exe"
        ));
        assert!(!is_stale_debug_autostart_path(
            r#""C:\Program Files\bloom\bloom.exe""#
        ));
        assert!(!is_stale_debug_autostart_path(
            r"C:\Users\Salivs\Data\laragon\www\bloom\src-tauri\target\release\bloom.exe"
        ));
    }

    #[test]
    fn test_resolve_bloom_autostart_exe_never_returns_debug() {
        if let Some(exe) = resolve_bloom_autostart_exe() {
            let str_val = exe.to_string_lossy();
            assert!(!is_stale_debug_autostart_path(&str_val));
        }
    }

    #[test]
    fn test_resolve_profile_dir_from_props() {
        let temp_dir = std::env::temp_dir().join(format!("bloom_test_profile_{}", std::process::id()));
        let _ = std::fs::create_dir_all(temp_dir.join("Default"));
        let _ = std::fs::create_dir_all(temp_dir.join("Profile 1"));
        let _ = std::fs::create_dir_all(temp_dir.join("Profile 14"));
        let _ = std::fs::create_dir_all(temp_dir.join("Guest Profile"));

        // 1. From relaunch command argument
        let cmd = r#""C:\Program Files\Google\Chrome\Application\chrome.exe" --profile-directory="Profile 14""#;
        assert_eq!(
            resolve_profile_dir_from_props(&temp_dir, Some(cmd), None, None, "Chrome"),
            Some("Profile 14".to_string())
        );

        // 2. From relaunch icon parent directory
        let icon_path = format!(r#""{}\Profile 1\Google Profile.ico",0"#, temp_dir.display());
        assert_eq!(
            resolve_profile_dir_from_props(&temp_dir, None, Some(&icon_path), None, "Chrome"),
            Some("Profile 1".to_string())
        );

        // 3. From AUMID with UserData suffix
        assert_eq!(
            resolve_profile_dir_from_props(&temp_dir, None, None, Some("Chrome.UserDataProfile14"), "Chrome"),
            Some("Profile 14".to_string())
        );
        assert_eq!(
            resolve_profile_dir_from_props(&temp_dir, None, None, Some("Chrome.UserDataGuestProfile"), "Chrome"),
            Some("Guest Profile".to_string())
        );

        // 4. Default profile from standard AUMID
        assert_eq!(
            resolve_profile_dir_from_props(&temp_dir, None, None, Some("Chrome"), "Chrome"),
            Some("Default".to_string())
        );
        assert_eq!(
            resolve_profile_dir_from_props(&temp_dir, None, None, Some("Google.Chrome"), "Chrome"),
            Some("Default".to_string())
        );

        // 5. Fallback
        assert_eq!(
            resolve_profile_dir_from_props(&temp_dir, None, None, None, "Chrome"),
            Some("Default".to_string())
        );

        let _ = std::fs::remove_dir_all(&temp_dir);
    }
}
