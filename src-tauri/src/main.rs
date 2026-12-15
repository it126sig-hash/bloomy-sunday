#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bluetooth;
mod commands;
mod diagnostics;
mod dock_extras;
mod notifications;
mod services;
mod shelf;
mod shelf_preview;
mod state;
mod tray;
mod types;
mod updater;
mod utils;
mod wifi;

use std::sync::atomic::Ordering;
use tauri::Manager;
use windows::core::BOOL;
use windows::Win32::System::Console::SetConsoleCtrlHandler;
use windows::Win32::System::Console::{CTRL_BREAK_EVENT, CTRL_CLOSE_EVENT, CTRL_C_EVENT};

use crate::commands::*;
use crate::services::*;
use crate::state::*;
use crate::utils::*;

static CONSOLE_APP_HANDLE: std::sync::OnceLock<tauri::AppHandle> = std::sync::OnceLock::new();

unsafe extern "system" fn ctrl_handler(ctrl_type: u32) -> BOOL {
    if ctrl_type == CTRL_C_EVENT || ctrl_type == CTRL_BREAK_EVENT || ctrl_type == CTRL_CLOSE_EVENT {
        SHUTTING_DOWN.store(true, Ordering::Relaxed);
        kill_slint_overlay_sidecar();
        if let Err(error) = bluetooth::stop_bluetooth_service() {
            diagnostics::record(
                "shutdown",
                &format!("Bluetooth service stop failed: {error}"),
            );
        }
        if let Err(error) = wifi::stop_wifi_notifications() {
            diagnostics::record("shutdown", &format!("Wi-Fi watcher stop failed: {error}"));
        }
        if let Err(error) = notifications::stop_listener() {
            diagnostics::record(
                "shutdown",
                &format!("notification listener stop failed: {error}"),
            );
        }
        if let Err(error) = shelf::stop_targets_from_console() {
            diagnostics::record(
                "shutdown",
                &format!("Shelf drop-target stop failed: {error}"),
            );
        }
        if let Some(app_handle) = CONSOLE_APP_HANDLE.get() {
            crate::commands::release_appbars(app_handle);
        } else {
            diagnostics::record(
                "shutdown",
                "Tauri AppHandle unavailable; skipping AppBar release from console handler",
            );
        }
        set_taskbar_visibility(true, true);
        NATIVE_TASKBAR_HIDDEN.store(false, Ordering::Relaxed);
        set_native_osd_suppressed(false);
    }
    BOOL(0)
}

static SLINT_OVERLAY_CHILD: std::sync::Mutex<Option<std::process::Child>> =
    std::sync::Mutex::new(None);

fn spawn_slint_overlay_sidecar(app: &tauri::AppHandle) {
    if !services::is_slint_overlay_hybrid() {
        return;
    }
    if let Some(ov) = app.get_webview_window("overlay") {
        let _ = ov.destroy();
    }
    let candidate = std::env::current_exe().ok().and_then(|exe| {
        let sibling = exe.with_file_name("ethra-overlay.exe");
        if sibling.exists() {
            return Some(sibling);
        }
        let mut cur = exe.parent();
        while let Some(dir) = cur {
            for profile in ["debug", "release"] {
                let dev_bin = dir.join("target").join(profile).join("ethra-overlay.exe");
                if dev_bin.exists() {
                    return Some(dev_bin);
                }
            }
            cur = dir.parent();
        }
        None
    });
    if let Some(bin) = candidate {
        if let Ok(child) = std::process::Command::new(bin).spawn() {
            if let Ok(mut guard) = SLINT_OVERLAY_CHILD.lock() {
                *guard = Some(child);
            }
        }
    }
}

pub(crate) fn kill_slint_overlay_sidecar() {
    let child = match SLINT_OVERLAY_CHILD.lock() {
        Ok(mut guard) => guard.take(),
        Err(poisoned) => {
            diagnostics::record(
                "shutdown",
                "Slint overlay child lock was poisoned; recovering it for cleanup",
            );
            poisoned.into_inner().take()
        }
    };

    let Some(mut child) = child else {
        return;
    };

    match child.try_wait() {
        Ok(Some(_)) => {}
        Ok(None) => {
            if let Err(error) = child.kill() {
                diagnostics::record(
                    "shutdown",
                    &format!("Slint overlay child termination failed: {error}"),
                );
            }
        }
        Err(error) => {
            diagnostics::record(
                "shutdown",
                &format!("Slint overlay child status check failed: {error}"),
            );
            if let Err(error) = child.kill() {
                diagnostics::record(
                    "shutdown",
                    &format!("Slint overlay child termination failed: {error}"),
                );
            }
        }
    }

    if let Err(error) = child.wait() {
        diagnostics::record(
            "shutdown",
            &format!("Waiting for Slint overlay child failed: {error}"),
        );
    }
}

fn main() {
    // Configure WebView2 memory & process optimizations before any webviews are created
    if std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_none() {
        std::env::set_var(
            "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            "--disable-features=CalculateNativeWinOcclusion --js-flags=--max-old-space-size=128 --enable-features=msLowFpsResourceSaver",
        );
    }

    let mut args = std::env::args_os();
    if args.nth(1).as_deref() == Some(std::ffi::OsStr::new("--taskbar-watchdog")) {
        if let (Some(pid), Some(marker)) = (args.next(), args.next()) {
            if let Ok(pid) = pid.to_string_lossy().parse::<u32>() {
                utils::run_taskbar_watchdog(pid, marker.into());
            }
        }
        return;
    }
    unsafe {
        let _ = SetConsoleCtrlHandler(Some(ctrl_handler), true);
    }

    // Single-instance enforcement
    unsafe {
        use windows::Win32::Foundation::{CloseHandle, GetLastError};
        use windows::Win32::System::Threading::{
            CreateEventW, CreateMutexW, OpenEventW, SetEvent, SYNCHRONIZATION_ACCESS_RIGHTS,
        };

        let mutex_name: Vec<u16> = "BloomSingleInstance"
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let event_name: Vec<u16> = "BloomOpenSettings"
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();

        let h_mutex = CreateMutexW(None, true, windows::core::PCWSTR(mutex_name.as_ptr())).ok();
        let err = GetLastError();

        if err.0 == 183 {
            // Another instance is already running — signal it to open settings
            if let Ok(h_event) = OpenEventW(
                SYNCHRONIZATION_ACCESS_RIGHTS(0x00100002),
                false,
                windows::core::PCWSTR(event_name.as_ptr()),
            ) {
                let _ = SetEvent(h_event);
                let _ = CloseHandle(h_event);
            }
            if let Some(h) = h_mutex {
                let _ = CloseHandle(h);
            }
            return;
        }

        if let Ok(h_event) = CreateEventW(
            None,
            false,
            false,
            windows::core::PCWSTR(event_name.as_ptr()),
        ) {
            let _ = SINGLE_INSTANCE_EVENT_HANDLE.set(h_event.0 as isize);
        }
        if let Some(h) = h_mutex {
            let _ = SINGLE_INSTANCE_MUTEX_HANDLE.set(h.0 as isize);
        }
    }

    diagnostics::initialize();
    setup_brightness_worker();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_drag::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            hide_native_osd,
            open_settings_window,
            close_settings_window,
            open_wifi_settings,
            open_sound_settings,
            open_notification_center,
            open_quick_settings,
            open_system_tray,
            set_ignore_cursor_events,
            set_window_height,
            resize_settings_window,
            hide_overlay,
            set_splash_fullscreen,
            sync_overlay_position,
            media_play_pause,
            media_next,
            media_previous,
            media_seek,
            select_media_source,
            open_media_source_app,
            init_dock,
            toggle_dock,
            change_dock_mode,
            change_notch_mode,
            get_available_monitors,
            sync_appbar,
            open_app,
            launch_new_instance,
            update_dock_rect,
            update_notch_rect,
            set_notch_open,
            set_dock_hovered,
            set_notch_hovered,
            set_notch_visible,
            setup_shelf_drop,
            shelf_thumbnail,
            shelf_drag_icon,
            shelf_prune,
            shelf_open,
            get_active_windows,
            get_tray_apps,
            show_tray_context_menu,
            activate_tray_icon,
            open_system_action,
            get_app_icon,
            get_installed_apps,
            save_pinned_apps,
            load_pinned_apps,
            clear_icon_cache,
            set_custom_icon,
            remove_custom_icon,
            get_custom_icons,
            set_menu_open,
            set_controls_overlay_visible,
            focus_window,
            focus_app_windows,
            peek_window,
            unpeek_window,
            close_window,
            force_close_window,
            quit_bloom,
            restart_bloom,
            get_volume,
            get_volume_state,
            get_brightness,
            set_volume,
            get_audio_sessions,
            set_app_volume,
            set_app_mute,
            set_volume_mixer_rect,
            clear_volume_mixer_rect,
            save_setting,
            load_settings,
            settings_file_readable,
            get_alttab_windows,
            switch_to_window,
            set_alttab_active,
            capture_window_thumbnail,
            get_wifi_status,
            set_wifi_state,
            wifi_toggle,
            get_bluetooth_state,
            set_bluetooth_state,
            bluetooth_toggle,
            open_bluetooth_settings,
            open_airplane_mode_settings,
            set_brightness,
            get_battery_saver_state,
            get_system_power_status,
            open_battery_saver_settings,
            get_system_accent_color,
            get_cpu_usage,
            get_ram_usage,
            get_disk_space,
            get_network_speed,
            export_settings_to_file,
            import_settings_from_file,
            reset_settings,
            updater::check_for_updates,
            updater::install_update,
            updater::get_update_state,
            dock_extras::get_dock_extras,
            dock_extras::open_dock_extra,
            dock_extras::eject_dock_extra,
            wifi::wifi_list_networks,
            wifi::wifi_scan,
            wifi::wifi_connect,
            wifi::wifi_disconnect,
            wifi::wifi_forget,
            wifi::wifi_open_settings,
            bluetooth::bluetooth_list_devices,
            bluetooth::bluetooth_set_connected,
            bluetooth::bluetooth_discovery,
            bluetooth::bluetooth_pair,
            bluetooth::bluetooth_pairing_respond,
            bluetooth::bluetooth_unpair,
            open_control_panel,
            open_this_pc,
            open_shell_folder,
            system_power_action,
            switch_virtual_desktop,
            get_virtual_desktops,
            get_power_presets,
            set_power_preset,
            get_foreground_app_name,
            get_foreground_window_info,
            is_autostart_enabled,
            set_autostart,
            notifications::windows_notification_access_status,
            notifications::request_windows_notification_access,
            notifications::get_windows_notifications,
            notifications::open_windows_notification_app,
            notifications::clear_windows_notifications,
            notifications::remove_windows_notification
        ])
        .setup(|app| {
            let _ = CONSOLE_APP_HANDLE.set(app.handle().clone());
            crate::shelf::initialize_main_thread(app.handle().clone())
                .map_err(std::io::Error::other)?;
            notifications::initialize(app.handle().clone());
            init_taskbar_marker(app.handle());
            // Populate the settings cache before anything else: a webview can
            // invoke save_setting as soon as it loads, which happens before the
            // rest of this hook runs.
            crate::utils::init_settings_cache(app.handle());
            // Crash-recovery: if a previous session was force-killed while the native
            // taskbar was hidden, restore it now. Runs before the frontend re-hides it
            // (init_dock fires after a delay), so the flag must be removed first.
            if taskbar_marker_exists() {
                restore_taskbar_after_crash();
                NATIVE_TASKBAR_HIDDEN.store(false, Ordering::Relaxed);
            }

            cleanup_stale_debug_autostart();

            // Update check on startup (non-blocking). Always runs so the UI can
            // show an update badge; auto-install only happens when the user
            // enabled it and the release has aged past the rollout gate.
            {
                let app_handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    updater::run_startup_check(app_handle).await;
                });
            }

            let window = app.get_webview_window("main").unwrap();
            let dock_win = app.get_webview_window("dock").unwrap();

            // Sync window rects initially and on event
            let win_clone = window.clone();
            let update_main_rect = move || {
                if let (Ok(p), Ok(s)) = (win_clone.outer_position(), win_clone.outer_size()) {
                    if let Ok(mut lock) = MAIN_WINDOW_RECT.lock() {
                        *lock = Some((p, s));
                    }
                }
            };

            let dock_clone = dock_win.clone();
            let update_dock_window_rect = move || {
                if let (Ok(p), Ok(s)) = (dock_clone.outer_position(), dock_clone.outer_size()) {
                    if let Ok(mut lock) = DOCK_WINDOW_RECT.lock() {
                        *lock = Some((p, s));
                    }
                }
            };

            update_main_rect();
            update_dock_window_rect();

            let u_main = update_main_rect.clone();
            let handle_for_events = app.handle().clone();
            window.on_window_event(move |e| match e {
                tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_) => {
                    u_main();
                    sync_overlays(&handle_for_events);
                }
                tauri::WindowEvent::ScaleFactorChanged { .. } => {
                    // Re-evaluate against the configured notch mode instead of
                    // registering unconditionally: on wake / display re-init a
                    // scale change in smart/peek mode must not reserve the top
                    // strip (issue #109).
                    let h = handle_for_events.clone();
                    tauri::async_runtime::spawn(async move {
                        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
                        reconcile_main_appbar(&h);
                        sync_overlays(&h);
                    });
                }
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    restore_taskbar_and_exit(&handle_for_events);
                }
                _ => {}
            });

            let u_dock = update_dock_window_rect.clone();
            let dock_for_events = dock_win.clone();
            let handle_for_dock_events = app.handle().clone();
            dock_win.on_window_event(move |e| match e {
                tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_) => {
                    u_dock();
                    sync_overlays(&handle_for_dock_events);
                }
                tauri::WindowEvent::ScaleFactorChanged { .. } => {
                    let h = handle_for_dock_events.clone();
                    if DOCK_APPBAR_REGISTERED.load(Ordering::Relaxed) {
                        let w = dock_for_events.clone();
                        tauri::async_runtime::spawn(async move {
                            tokio::time::sleep(std::time::Duration::from_millis(500)).await;
                            register_dock_appbar(w);
                            sync_overlays(&h);
                        });
                    } else {
                        sync_overlays(&h);
                    }
                }
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    restore_taskbar_and_exit(&handle_for_dock_events);
                }
                _ => {}
            });

            sync_overlays(app.handle());

            // Initialize the overlay window — on Windows, set_position doesn't
            // take effect on a window that has never been shown. Show it once
            // to register it with the compositor, then hide immediately.
            if let Some(ov_win) = app.get_webview_window("overlay") {
                let _ = ov_win.show();
                let _ = ov_win.hide();
                let overlay_handle = app.handle().clone();
                ov_win.on_window_event(move |e| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = e {
                        api.prevent_close();
                        restore_taskbar_and_exit(&overlay_handle);
                    }
                });
            }

            watch_webview_processes(app.handle());
            setup_mouse_hook(app.handle().clone());
            setup_display_change_monitor(app.handle().clone());
            setup_window_change_hook(app.handle().clone());
            {
                let _ = crate::state::THUMBNAIL_CACHE
                    .set(std::sync::Mutex::new(std::collections::HashMap::new()));
                let _ = crate::state::FOCUS_TIMESTAMPS
                    .set(std::sync::Mutex::new(std::collections::HashMap::new()));
                // Initialize before the scan so its results are actually stored.
                let _ = crate::state::INSTALLED_APPS_CACHE.set(std::sync::Mutex::new(Vec::new()));
            }
            setup_thumbnail_capture(app.handle().clone());
            trigger_app_scan();
            let tx = setup_system_worker(app.handle().clone());
            let _ = COMMAND_SENDER.set(tx.clone());
            services::setup_keyboard_hook(app.handle().clone());
            spawn_slint_overlay_sidecar(app.handle());
            setup_taskbar_hook();
            setup_audio_visualization(app.handle().clone());
            setup_settings_watcher(app.handle().clone());
            diagnostics::record("services_ready", "hooks and settings watcher initialized");
            wifi::setup_wifi_notifications(app.handle().clone());
            bluetooth::initialize_bluetooth_service(app.handle().clone());

            // Listen for second-instance signal to open settings
            if let Some(&h_event) = SINGLE_INSTANCE_EVENT_HANDLE.get() {
                if h_event != 0 {
                    let app_handle = app.handle().clone();
                    std::thread::spawn(move || {
                        use windows::Win32::Foundation::{HANDLE, WAIT_OBJECT_0};
                        use windows::Win32::System::Threading::{WaitForSingleObject, INFINITE};
                        let h_event = HANDLE(h_event as *mut _);
                        loop {
                            let result = unsafe { WaitForSingleObject(h_event, INFINITE) };
                            if result == WAIT_OBJECT_0 {
                                crate::commands::open_settings_window(app_handle.clone());
                            }
                        }
                    });
                }
            }

            if let Some(settings_win) = app.get_webview_window("settings") {
                #[cfg(target_os = "windows")]
                {
                    let _ = window_vibrancy::apply_mica(&settings_win, None);
                }
                let win_clone = settings_win.clone();
                settings_win.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = win_clone.hide();
                        tauri::async_runtime::spawn(async {
                            tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
                            crate::utils::trim_app_working_set();
                        });
                    }
                });
            }

            // Startup & periodic idle memory working set trimming
            tauri::async_runtime::spawn(async {
                tokio::time::sleep(tokio::time::Duration::from_secs(15)).await;
                crate::utils::trim_app_working_set();

                loop {
                    tokio::time::sleep(tokio::time::Duration::from_secs(180)).await;
                    if !crate::state::ALT_TAB_ACTIVE.load(std::sync::atomic::Ordering::Relaxed)
                        && !crate::state::SHUTTING_DOWN.load(std::sync::atomic::Ordering::Relaxed)
                    {
                        crate::utils::trim_app_working_set();
                    }
                }
            });
            {
                use tauri::menu::{Menu, MenuItem};
                use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
                let quit_item =
                    MenuItem::with_id(app, "quit", "Quit Bloomy Sunday", true, None::<&str>)?;
                let restart_item =
                    MenuItem::with_id(app, "restart", "Restart Bloomy Sunday", true, None::<&str>)?;
                let settings_item =
                    MenuItem::with_id(app, "settings", "Open Settings", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&settings_item, &restart_item, &quit_item])?;
                let ah = app.handle().clone();
                TrayIconBuilder::new()
                    .icon(app.default_window_icon().unwrap().clone())
                    .tooltip("Bloomy Sunday")
                    .menu(&menu)
                    .on_menu_event(move |_, event| match event.id().as_ref() {
                        "quit" => {
                            if let Err(error) = wifi::stop_wifi_notifications() {
                                diagnostics::record(
                                    "shutdown",
                                    &format!("Wi-Fi watcher stop failed: {error}"),
                                );
                            }
                            if let Err(error) = notifications::stop_listener() {
                                diagnostics::record(
                                    "shutdown",
                                    &format!("notification listener stop failed: {error}"),
                                );
                            }
                            if let Err(error) = bluetooth::stop_bluetooth_service() {
                                diagnostics::record(
                                    "shutdown",
                                    &format!("Bluetooth service stop failed: {error}"),
                                );
                            }
                            if let Err(error) = crate::shelf::stop_targets(&ah) {
                                diagnostics::record(
                                    "shutdown",
                                    &format!("Shelf drop-target stop failed: {error}"),
                                );
                            }
                            diagnostics::record("shutdown", "source=tray");
                            SHUTTING_DOWN.store(true, Ordering::Relaxed);
                            crate::commands::release_appbars(&ah);
                            set_taskbar_visibility(true, true);
                            NATIVE_TASKBAR_HIDDEN.store(false, Ordering::Relaxed);
                            set_native_osd_suppressed(false);
                            kill_slint_overlay_sidecar();

                            ah.exit(0);
                        }
                        "restart" => {
                            if let Err(error) = wifi::stop_wifi_notifications() {
                                diagnostics::record(
                                    "restart",
                                    &format!("Wi-Fi watcher stop failed: {error}"),
                                );
                            }
                            if let Err(error) = notifications::stop_listener() {
                                diagnostics::record(
                                    "restart",
                                    &format!("notification listener stop failed: {error}"),
                                );
                            }
                            if let Err(error) = bluetooth::stop_bluetooth_service() {
                                diagnostics::record(
                                    "restart",
                                    &format!("Bluetooth service stop failed: {error}"),
                                );
                            }
                            if let Err(error) = crate::shelf::stop_targets(&ah) {
                                diagnostics::record(
                                    "restart",
                                    &format!("Shelf drop-target stop failed: {error}"),
                                );
                            }
                            diagnostics::record("restart", "source=tray");
                            SHUTTING_DOWN.store(true, Ordering::Relaxed);
                            crate::commands::release_appbars(&ah);
                            if let Some(w) = ah.get_webview_window("settings") {
                                let _ = w.destroy();
                            }
                            set_taskbar_visibility(true, true);
                            NATIVE_TASKBAR_HIDDEN.store(false, Ordering::Relaxed);
                            set_native_osd_suppressed(false);
                            kill_slint_overlay_sidecar();
                            close_single_instance_handles();

                            ah.restart();
                        }
                        "settings" => {
                            crate::commands::open_settings_window(ah.clone());
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            crate::commands::open_settings_window(tray.app_handle().clone());
                        }
                    })
                    .build(app)?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");
    let app_handle = app.handle().clone();
    app.run(move |_, event| {
        if let tauri::RunEvent::Exit = event {
            SHUTTING_DOWN.store(true, Ordering::Relaxed);
            if let Err(error) = wifi::stop_wifi_notifications() {
                diagnostics::record("shutdown", &format!("Wi-Fi watcher stop failed: {error}"));
            }
            if let Err(error) = notifications::stop_listener() {
                diagnostics::record(
                    "shutdown",
                    &format!("notification listener stop failed: {error}"),
                );
            }
            if let Err(error) = bluetooth::stop_bluetooth_service() {
                diagnostics::record(
                    "shutdown",
                    &format!("Bluetooth service stop failed: {error}"),
                );
            }
            if let Err(error) = crate::shelf::stop_targets(&app_handle) {
                diagnostics::record(
                    "shutdown",
                    &format!("Shelf drop-target stop failed: {error}"),
                );
            }
            crate::commands::release_appbars(&app_handle);
            diagnostics::record("exit", "restoring native taskbar");
            kill_slint_overlay_sidecar();
            set_taskbar_visibility(true, true);
            NATIVE_TASKBAR_HIDDEN.store(false, Ordering::Relaxed);
            set_native_osd_suppressed(false);
        }
    });
}
