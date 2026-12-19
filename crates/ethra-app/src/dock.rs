use crate::dock_model::{combine_apps, item_signature, DockItem};
use crate::{DockEntry, DockWindow};
use ethra_core::dock::{
    default_pinned_apps_path, group_windows, item_key, load_pinned_apps, save_pinned_apps,
};
use ethra_core::settings::load_default_raw_settings;
use ethra_core::types::RgbaImageData;
use ethra_win32::dock_windows::get_dock_windows;
use ethra_win32::icon::get_window_icon_rgba;
use ethra_win32::window::{get_target_monitor_rect, hwnd_from_handle};
use slint::winit_030::WinitWindowAccessor;
use slint::{
    CloseRequestResponse, ComponentHandle, Image, ModelRc, Rgba8Pixel, SharedPixelBuffer,
    SharedString, Timer, TimerMode, VecModel,
};
use std::error::Error;
use std::rc::Rc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, SetWindowPos, HWND_TOPMOST, SWP_NOACTIVATE,
};

fn position_dock_window(window: &DockWindow) {
    let bounds = get_target_monitor_rect(Some("primary"));
    let width = (64.0 * window.window().scale_factor() as f64).round() as i32;
    let handle = window.window().window_handle();
    if let Some(hwnd) = hwnd_from_handle(&handle) {
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                bounds.x,
                bounds.y,
                width.max(1),
                bounds.height.max(1),
                SWP_NOACTIVATE,
            );
        }
    }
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
                let _ = std::process::Command::new(executable).arg("--settings").spawn();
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
            if !pins.iter().any(|existing| ethra_core::dock::is_same_app(existing, &pin)) {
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

    window.show()?;
    position_dock_window(&window);
    // Winit may apply its initial centered placement after `show`; reassert the
    // monitor-edge bounds once native window creation has settled.
    let startup_position_timer = Timer::default();
    let weak_window = window.as_weak();
    startup_position_timer.start(TimerMode::SingleShot, Duration::from_millis(120), move || {
        if let Some(window) = weak_window.upgrade() {
            position_dock_window(&window);
        }
    });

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
    worker
        .join()
        .map_err(|_| std::io::Error::other("Dock refresh worker panicked"))?;
    run_result?;
    Ok(())
}
