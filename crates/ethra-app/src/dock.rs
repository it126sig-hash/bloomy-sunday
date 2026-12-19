use crate::dock_model::{DockItem, combine_apps, item_signature};
use crate::{DockEntry, DockWindow};
use ethra_core::dock::{
    default_pinned_apps_path, group_windows, item_key, load_pinned_apps, save_pinned_apps,
};
use ethra_core::settings::load_default_raw_settings;
use ethra_core::types::RgbaImageData;
use ethra_win32::appbar::DockAppBar;
use ethra_win32::dock_windows::get_dock_windows;
use ethra_win32::icon::get_window_icon_rgba;
use ethra_win32::taskbar::{TaskbarLease, recover_stale_marker};
use ethra_win32::window::{get_monitor_count, get_target_monitor_rect, hwnd_from_handle};
use slint::winit_030::WinitWindowAccessor;
use slint::{
    CloseRequestResponse, ComponentHandle, Image, ModelRc, Rgba8Pixel, SharedPixelBuffer,
    SharedString, Timer, TimerMode, VecModel,
};
use std::cell::RefCell;
use std::error::Error;
use std::rc::Rc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use windows::Win32::Foundation::{CloseHandle, ERROR_ALREADY_EXISTS, GetLastError, HANDLE, RECT};
use windows::Win32::System::Threading::{CreateMutexW, ReleaseMutex};
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, HWND_TOPMOST, SWP_NOACTIVATE, SetWindowPos,
};
use windows::core::w;

struct DockInstanceGuard(HANDLE);

impl DockInstanceGuard {
    fn acquire() -> Result<Self, Box<dyn Error>> {
        let handle = unsafe { CreateMutexW(None, true, w!("BloomSingleInstance"))? };
        if unsafe { GetLastError() } == ERROR_ALREADY_EXISTS {
            unsafe { CloseHandle(handle)? };
            return Err("Bloom is already running; Dock will not take taskbar ownership".into());
        }
        Ok(Self(handle))
    }
}

impl Drop for DockInstanceGuard {
    fn drop(&mut self) {
        unsafe {
            let _ = ReleaseMutex(self.0);
            let _ = CloseHandle(self.0);
        }
    }
}

fn position_dock_window(window: &DockWindow, appbar_bounds: Option<RECT>) {
    let bounds = get_target_monitor_rect(Some("primary"));
    let width = (64.0 * window.window().scale_factor() as f64).round() as i32;
    let handle = window.window().window_handle();
    if let Some(hwnd) = hwnd_from_handle(&handle) {
        let (x, y, width, height) = appbar_bounds.map_or(
            (bounds.x, bounds.y, width.max(1), bounds.height.max(1)),
            |rect| {
                (
                    rect.left,
                    rect.top,
                    rect.right - rect.left,
                    rect.bottom - rect.top,
                )
            },
        );
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                x,
                y,
                width.max(1),
                height.max(1),
                SWP_NOACTIVATE,
            );
        }
    }
}

fn taskbar_marker_path() -> Option<std::path::PathBuf> {
    std::env::var_os("APPDATA").map(|app_data| {
        std::path::PathBuf::from(app_data)
            .join("com.sehaz.bloom")
            .join("taskbar_hidden.flag")
    })
}

fn dock_takeover_supported() -> bool {
    if get_monitor_count() != 1 {
        return false;
    }
    load_default_raw_settings()
        .map(|settings| {
            settings
                .get("bloom-dock-enabled")
                .is_none_or(|value| value == "true")
                && settings
                    .get("bloom-dock-mode")
                    .is_some_and(|value| value == "fixed")
                && settings
                    .get("bloom-dock-position")
                    .is_none_or(|value| value == "left")
                && settings
                    .get("bloom-dock-display")
                    .is_none_or(|value| value == "primary")
        })
        .unwrap_or(false)
}

struct RenderItem {
    item: DockItem,
    icon: Option<RgbaImageData>,
}

fn read_items() -> Vec<DockItem> {
    let pins = default_pinned_apps_path()
        .and_then(|path| load_pinned_apps(&path))
        .unwrap_or_else(|error| {
            eprintln!("Dock pin read failed: {error}");
            Vec::new()
        });
    let separate_profiles = load_default_raw_settings()
        .map(|settings| {
            settings
                .get("bloom-dock-separate-browser-profiles")
                .is_none_or(|value| value != "false")
        })
        .unwrap_or_else(|error| {
            eprintln!("Dock settings read failed: {error}");
            true
        });
    let windows = group_windows(get_dock_windows(), separate_profiles);
    let foreground = unsafe { GetForegroundWindow().0 as isize };
    combine_apps(&pins, &windows, foreground)
}

fn render_items(items: Vec<DockItem>) -> Vec<RenderItem> {
    items
        .into_iter()
        .map(|item| {
            let hwnd = item.app.hwnd.unwrap_or_default();
            let icon = get_window_icon_rgba(hwnd, &item.app.path);
            RenderItem { item, icon }
        })
        .collect()
}

fn to_entry(render: RenderItem) -> DockEntry {
    let name = &render.item.app.name;
    let glyph = name
        .chars()
        .find(|ch| ch.is_alphanumeric())
        .unwrap_or('?')
        .to_uppercase()
        .collect::<String>();
    let icon = render.icon.as_ref().map(|data| {
        let buffer =
            SharedPixelBuffer::<Rgba8Pixel>::clone_from_slice(&data.rgba, data.width, data.height);
        Image::from_rgba8(buffer)
    });
    DockEntry {
        key: SharedString::from(item_key(&render.item.app)),
        name: SharedString::from(name.as_str()),
        glyph: SharedString::from(glyph),
        icon: icon.clone().unwrap_or_default(),
        has_icon: icon.is_some(),
        pinned: render.item.pinned,
        running: render.item.app.is_running,
        focused: render.item.focused,
    }
}

pub fn run() -> Result<(), Box<dyn Error>> {
    let _instance_guard = DockInstanceGuard::acquire()?;
    let marker = taskbar_marker_path();
    let mut marker_recovered = false;
    if let Some(marker) = marker.as_deref() {
        match recover_stale_marker(marker) {
            Ok(()) => marker_recovered = true,
            Err(error) => eprintln!("Taskbar marker recovery failed; takeover disabled: {error}"),
        }
    }

    let window = DockWindow::new()?;
    window.window().with_winit_window(|native_window| {
        use slint::winit_030::winit::platform::windows::WindowExtWindows;
        native_window.set_skip_taskbar(true);
    });
    window.on_activate_app(|key| {
        let Some(item) = read_items()
            .into_iter()
            .find(|item| item_key(&item.app) == key.as_str())
        else {
            return;
        };
        if let Some(hwnd) = item.app.hwnd {
            let _ = ethra_win32::alttab::switch_to_window(hwnd);
        } else if item.app.path == "bloom-settings" {
            if let Ok(executable) = std::env::current_exe() {
                let _ = std::process::Command::new(executable)
                    .arg("--settings")
                    .spawn();
            }
        } else {
            let _ = ethra_win32::alttab::launch_new_instance(&item.app.path);
        }
    });
    window.on_toggle_pin(|key| {
        let items = read_items();
        let Some(app) = items
            .iter()
            .find(|item| item_key(&item.app) == key.as_str())
            .map(|item| item.app.clone())
        else {
            return;
        };
        let mut pins: Vec<_> = items
            .into_iter()
            .filter(|item| item.pinned)
            .map(|item| item.app)
            .collect();
        if let Some(index) = pins.iter().position(|app| item_key(app) == key.as_str()) {
            pins.remove(index);
        } else {
            let mut pin = app;
            pin.is_running = false;
            pin.hwnd = None;
            pin.all_hwnds = None;
            if !pins
                .iter()
                .any(|existing| ethra_core::dock::is_same_app(existing, &pin))
            {
                pins.push(pin);
            }
        }
        match default_pinned_apps_path().and_then(|path| save_pinned_apps(&path, &pins)) {
            Ok(()) => {}
            Err(error) => eprintln!("Dock pin update failed: {error}"),
        }
    });
    window.on_close_requested(|| {
        let _ = slint::quit_event_loop();
    });
    window.window().on_close_requested(|| {
        let _ = slint::quit_event_loop();
        CloseRequestResponse::HideWindow
    });

    let takeover_requested = marker.is_some() && marker_recovered && dock_takeover_supported();
    if !takeover_requested {
        eprintln!("Dock taskbar takeover is disabled by its settings or monitor layout");
    }
    window.show()?;
    let native_owners = Rc::new(RefCell::new(NativeDockOwners::default()));
    let fatal_startup_error = Rc::new(RefCell::new(None::<String>));
    // Winit may apply its initial centered placement after `show`; reassert the
    // monitor-edge bounds after the event loop has created the native HWND.
    let startup_position_timer = Timer::default();
    let weak_window = window.as_weak();
    let startup_owners = Rc::clone(&native_owners);
    let startup_error = Rc::clone(&fatal_startup_error);
    let marker_for_startup = marker.clone();
    startup_position_timer.start(
        TimerMode::SingleShot,
        Duration::from_millis(160),
        move || {
            if let Some(window) = weak_window.upgrade() {
                let mut appbar_bounds = None;
                if takeover_requested {
                    if let Some(hwnd) = hwnd_from_handle(&window.window().window_handle()) {
                        let monitor = get_target_monitor_rect(Some("primary"));
                        let monitor = RECT {
                            left: monitor.x,
                            top: monitor.y,
                            right: monitor.x + monitor.width,
                            bottom: monitor.y + monitor.height,
                        };
                        let width =
                            (64.0 * window.window().scale_factor() as f64).round() as i32;
                        match DockAppBar::register_left(hwnd, monitor, width.max(1)) {
                            Ok((owner, bounds)) => {
                                startup_owners.borrow_mut().appbar = Some(owner);
                                appbar_bounds = Some(bounds);
                            }
                            Err(error) => eprintln!(
                                "Dock AppBar registration failed; taskbar remains visible: {error}"
                            ),
                        }
                    } else {
                        eprintln!("Dock HWND unavailable after startup; taskbar remains visible");
                    }

                    if appbar_bounds.is_some() {
                        if let (Some(marker), Some(executable)) = (
                            marker_for_startup.as_deref(),
                            std::env::current_exe().ok(),
                        ) {
                            match TaskbarLease::acquire(marker, &executable) {
                                Ok(lease) => startup_owners.borrow_mut().taskbar = Some(lease),
                                Err(error) if marker.exists() => {
                                    let message = format!(
                                        "taskbar rollback is incomplete; exiting so the watchdog can restore it: {error}"
                                    );
                                    eprintln!("{message}");
                                    *startup_error.borrow_mut() = Some(message);
                                    startup_owners.borrow_mut().appbar.take();
                                    let _ = slint::quit_event_loop();
                                }
                                Err(error) => eprintln!(
                                    "Taskbar takeover failed; native taskbar remains visible: {error}"
                                ),
                            }
                        }
                    }
                }
                position_dock_window(&window, appbar_bounds);
            }
        },
    );

    let (stop_sender, stop_receiver) = mpsc::channel::<()>();
    let latest: Arc<Mutex<Option<Vec<RenderItem>>>> = Arc::new(Mutex::new(None));
    let queued = Arc::new(AtomicBool::new(false));
    let weak_window = window.as_weak();
    let worker = std::thread::Builder::new()
        .name("dock-window-refresh".into())
        .spawn({
            let latest = Arc::clone(&latest);
            let queued = Arc::clone(&queued);
            move || {
                let mut last_signature = None;
                loop {
                    let items = read_items();
                    let signature = item_signature(&items);
                    if last_signature.as_ref() != Some(&signature) {
                        last_signature = Some(signature);
                        let rendered = render_items(items);
                        if let Ok(mut slot) = latest.lock() {
                            *slot = Some(rendered);
                        }
                        if !queued.swap(true, Ordering::AcqRel) {
                            let latest_for_ui = Arc::clone(&latest);
                            let queued_for_ui = Arc::clone(&queued);
                            let weak_for_ui = weak_window.clone();
                            if slint::invoke_from_event_loop(move || {
                                queued_for_ui.store(false, Ordering::Release);
                                if let Some(window) = weak_for_ui.upgrade() {
                                    if let Ok(mut slot) = latest_for_ui.lock() {
                                        if let Some(items) = slot.take() {
                                            let entries: Vec<DockEntry> =
                                                items.into_iter().map(to_entry).collect();
                                            window.set_apps(ModelRc::from(Rc::new(
                                                VecModel::from(entries),
                                            )));
                                        }
                                    }
                                }
                            })
                            .is_err()
                            {
                                queued.store(false, Ordering::Release);
                                break;
                            }
                        }
                    }
                    match stop_receiver.recv_timeout(Duration::from_millis(1000)) {
                        Ok(()) | Err(RecvTimeoutError::Disconnected) => break,
                        Err(RecvTimeoutError::Timeout) => {}
                    }
                }
            }
        })?;

    let run_result = window.run();
    let _ = stop_sender.send(());
    let worker_result = worker
        .join()
        .map_err(|_| std::io::Error::other("Dock refresh worker panicked"));
    let mut owners = native_owners.borrow_mut();
    drop(owners.appbar.take());
    let restore_result = owners
        .taskbar
        .as_mut()
        .map_or(Ok(()), TaskbarLease::restore);
    drop(owners);
    run_result?;
    worker_result?;
    restore_result?;
    if let Some(error) = fatal_startup_error.borrow_mut().take() {
        return Err(std::io::Error::other(error).into());
    }
    Ok(())
}

#[derive(Default)]
struct NativeDockOwners {
    appbar: Option<DockAppBar>,
    taskbar: Option<TaskbarLease>,
}
