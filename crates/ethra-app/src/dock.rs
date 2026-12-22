mod menu;
mod preview;
mod quick_panel;

use crate::dock_model::{combine_apps, item_signature, move_item, retain_order, DockItem};
use crate::{DockEntry, DockWindow};
use ethra_core::dock::{
    default_pinned_apps_path, group_windows, item_key, load_pinned_apps, save_pinned_apps,
};
use ethra_core::settings::load_default_raw_settings;
use ethra_core::types::RgbaImageData;
use ethra_win32::appbar::DockAppBar;
use ethra_win32::dock_windows::get_dock_windows;
use ethra_win32::icon::get_window_icon_rgba;
use ethra_win32::taskbar::{recover_stale_marker, TaskbarLease};
use ethra_win32::thumbnail::capture_hwnd_rgba;
use ethra_win32::window::{
    apply_overlay_styles, exclude_from_shell_switchers, get_monitor_count, get_target_monitor_rect,
    hwnd_from_handle,
};
use slint::winit_030::WinitWindowAccessor;
use slint::Model;
use slint::{
    CloseRequestResponse, ComponentHandle, Image, ModelRc, PhysicalPosition, Rgba8Pixel,
    SharedPixelBuffer, SharedString, Timer, TimerMode, VecModel,
};
use std::cell::RefCell;
use std::error::Error;
use std::rc::Rc;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use windows::core::w;
use windows::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, HANDLE, RECT};
use windows::Win32::System::SystemInformation::GetLocalTime;
use windows::Win32::System::Threading::{CreateMutexW, ReleaseMutex};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetForegroundWindow, GetWindowRect, SetWindowPos, HWND_TOPMOST, SWP_FRAMECHANGED,
    SWP_NOACTIVATE,
};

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

struct LiveSettings {
    logical_width: AtomicI32,
    preview_enabled: AtomicBool,
}

impl LiveSettings {
    fn refresh(&self, settings: &ethra_core::settings::RawSettings) {
        let width = settings
            .get("bloom-dock-width")
            .and_then(|value| value.parse::<i32>().ok())
            .unwrap_or(48)
            .clamp(40, 64);
        self.logical_width.store(width, Ordering::Relaxed);
        self.preview_enabled.store(
            settings
                .get("bloom-dock-preview-enabled")
                .is_none_or(|v| v != "false"),
            Ordering::Relaxed,
        );
    }
}

fn position_dock_window(window: &DockWindow, width: i32) -> bool {
    // The shell reservation can start inside the monitor. The window never does.
    let bounds = get_target_monitor_rect(Some("primary"));
    let (x, y, height) = (bounds.x, bounds.y, bounds.height.max(1));
    let handle = window.window().window_handle();
    let Some(hwnd) = hwnd_from_handle(&handle) else {
        return false;
    };
    exclude_from_shell_switchers(hwnd);
    let matches = |actual: RECT| {
        actual.left == x
            && actual.top == y
            && actual.right - actual.left == width
            && (actual.bottom - actual.top) >= height - 2
    };
    let mut actual = RECT::default();
    if unsafe { GetWindowRect(hwnd, &mut actual) }.is_ok() && matches(actual) {
        return true;
    }
    apply_overlay_styles(hwnd);
    window.window().set_position(PhysicalPosition::new(x, y));
    unsafe {
        let _ = SetWindowPos(
            hwnd,
            Some(HWND_TOPMOST),
            x,
            y,
            width,
            height,
            SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
        GetWindowRect(hwnd, &mut actual).is_ok() && matches(actual)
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
    avatar: Option<RgbaImageData>,
    badge: String,
}

#[derive(Clone, Debug)]
pub(crate) struct CapturedDockPreview {
    pub(crate) generation: u64,
    pub(crate) app_key: String,
    pub(crate) hwnd: isize,
    pub(crate) title: String,
    pub(crate) image: Option<RgbaImageData>,
}

struct DockPreviewRequest {
    generation: u64,
    app_key: String,
    windows: Vec<(isize, String)>,
}

struct PreviewQueue {
    pending: Option<DockPreviewRequest>,
    stopping: bool,
}

pub(crate) struct DockPreviewWorker {
    queue: Arc<(Mutex<PreviewQueue>, Condvar)>,
    generation: Arc<AtomicU64>,
}

impl DockPreviewWorker {
    pub(crate) fn new() -> (Self, Receiver<CapturedDockPreview>) {
        let queue = Arc::new((
            Mutex::new(PreviewQueue {
                pending: None,
                stopping: false,
            }),
            Condvar::new(),
        ));
        let generation = Arc::new(AtomicU64::new(0));
        let worker_queue = Arc::clone(&queue);
        let worker_generation = Arc::clone(&generation);
        let (sender, receiver) = mpsc::channel();

        // Detached deliberately: PrintWindow can block on a hung target window,
        // so Dock shutdown must never wait for an in-flight capture to finish.
        thread::spawn(move || loop {
            let request = {
                let (lock, changed) = &*worker_queue;
                let Ok(state) = lock.lock() else { return };
                let mut state = match changed
                    .wait_while(state, |state| state.pending.is_none() && !state.stopping)
                {
                    Ok(state) => state,
                    Err(_) => return,
                };
                if state.stopping {
                    return;
                }
                state.pending.take()
            };
            let Some(request) = request else { continue };

            for (hwnd, title) in request.windows {
                if worker_generation.load(Ordering::Acquire) != request.generation {
                    break;
                }
                let image = capture_hwnd_rgba(hwnd, 320, 200);
                if worker_generation.load(Ordering::Acquire) != request.generation {
                    break;
                }
                if sender
                    .send(CapturedDockPreview {
                        generation: request.generation,
                        app_key: request.app_key.clone(),
                        hwnd,
                        title,
                        image,
                    })
                    .is_err()
                {
                    return;
                }
            }
        });

        (Self { queue, generation }, receiver)
    }

    pub(crate) fn request(&self, app_key: String, windows: Vec<(isize, String)>) -> u64 {
        let generation = self.generation.fetch_add(1, Ordering::AcqRel) + 1;
        let (lock, changed) = &*self.queue;
        if let Ok(mut state) = lock.lock() {
            if !state.stopping {
                state.pending = Some(DockPreviewRequest {
                    generation,
                    app_key,
                    windows,
                });
                changed.notify_one();
            }
        }
        generation
    }

    pub(crate) fn cancel(&self) -> u64 {
        let generation = self.generation.fetch_add(1, Ordering::AcqRel) + 1;
        let (lock, changed) = &*self.queue;
        if let Ok(mut state) = lock.lock() {
            state.pending = None;
            changed.notify_one();
        }
        generation
    }
}

impl Drop for DockPreviewWorker {
    fn drop(&mut self) {
        self.generation.fetch_add(1, Ordering::AcqRel);
        let (lock, changed) = &*self.queue;
        if let Ok(mut state) = lock.lock() {
            state.stopping = true;
            state.pending = None;
            changed.notify_one();
        }
    }
}

fn read_items(live: Option<&LiveSettings>) -> Vec<DockItem> {
    let pins = default_pinned_apps_path()
        .and_then(|path| load_pinned_apps(&path))
        .unwrap_or_else(|error| {
            eprintln!("Dock pin read failed: {error}");
            Vec::new()
        });
    let separate_profiles = load_default_raw_settings()
        .map(|settings| {
            if let Some(live) = live {
                live.refresh(&settings);
            }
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
            use ethra_win32::icon::chrome_dock_image;
            let app = &item.app;
            let hwnd = app.hwnd.unwrap_or_default();
            let profile = app.profile_id.as_deref().filter(|id| !id.is_empty());
            let browser = ethra_win32::icon::is_chrome_browser(&app.path);
            let icon = if ethra_core::dock::chrome_web_app_id(&app.path).is_some() {
                chrome_dock_image(profile.unwrap_or("Default"), Some(&app.path))
                    .or_else(|| app.hwnd.and_then(|hwnd| get_window_icon_rgba(hwnd, "")))
            } else {
                get_window_icon_rgba(hwnd, &app.path)
            };
            let avatar = profile
                .filter(|_| browser)
                .and_then(|id| chrome_dock_image(id, None));
            let badge = profile
                .filter(|_| browser)
                .map(|id| {
                    id.strip_prefix("Profile ")
                        .unwrap_or(id)
                        .chars()
                        .take(2)
                        .collect()
                })
                .unwrap_or_default();
            RenderItem {
                item,
                icon,
                avatar,
                badge,
            }
        })
        .collect()
}

fn update_clock(window: &DockWindow) {
    let now = unsafe { GetLocalTime() };
    window.set_clock_hour(SharedString::from(format!("{:02}", now.wHour)));
    window.set_clock_minute(SharedString::from(format!("{:02}", now.wMinute)));
    window.set_clock_date(SharedString::from(format!(
        "{:02}/{:02}",
        now.wDay, now.wMonth
    )));
}

fn to_entry(render: RenderItem) -> DockEntry {
    let name = &render.item.app.name;
    let glyph = name
        .chars()
        .find(|ch| ch.is_alphanumeric())
        .unwrap_or('?')
        .to_uppercase()
        .collect::<String>();
    let to_image = |data: &RgbaImageData| {
        let buffer =
            SharedPixelBuffer::<Rgba8Pixel>::clone_from_slice(&data.rgba, data.width, data.height);
        Image::from_rgba8(buffer)
    };
    let icon = render.icon.as_ref().map(to_image);
    DockEntry {
        key: SharedString::from(item_key(&render.item.app)),
        name: SharedString::from(name.as_str()),
        glyph: SharedString::from(glyph),
        icon: icon.clone().unwrap_or_default(),
        has_icon: icon.is_some(),
        avatar: render.avatar.as_ref().map(to_image).unwrap_or_default(),
        has_avatar: render.avatar.is_some(),
        badge: render.badge.into(),
        pinned: render.item.pinned,
        running: render.item.app.is_running,
        launching: false,
        focused: render.item.focused,
        show_divider: false,
    }
}

fn reorder(window: &DockWindow, source: &str, target: &str) -> std::io::Result<()> {
    let mut entries: Vec<_> = window.get_apps().iter().collect();
    let Some(item) = entries.iter().find(|e| e.key == source) else {
        return Ok(());
    };
    if !entries
        .iter()
        .any(|e| e.key == target && e.pinned == item.pinned)
    {
        return Ok(());
    }
    if item.pinned {
        let path = default_pinned_apps_path()?;
        let mut pins = load_pinned_apps(&path)?;
        if !move_item(&mut pins, source, target, item_key) {
            return Ok(());
        }
        save_pinned_apps(&path, &pins)?;
    }
    if move_item(&mut entries, source, target, |e| e.key.to_string()) {
        display_entries(window, entries);
    }
    Ok(())
}

fn display_entries(window: &DockWindow, mut entries: Vec<DockEntry>) {
    if let Some(entry) = entries.iter().find(|item| item.focused) {
        window.set_focus_name(entry.name.clone());
    } else if !entries.iter().any(|item| item.running && item.name == window.get_focus_name()) {
        window.set_focus_name("Desktop".into());
    }
    let first_running = entries.partition_point(|e| e.pinned);
    for (index, entry) in entries.iter_mut().enumerate() {
        entry.show_divider = index == first_running && index > 0;
    }
    window.set_apps(ModelRc::from(Rc::new(VecModel::from(entries))));
}

pub fn run(managed: bool) -> Result<(), Box<dyn Error>> {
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
    let live = Arc::new(LiveSettings {
        logical_width: AtomicI32::new(48),
        preview_enabled: AtomicBool::new(true),
    });
    if let Ok(settings) = load_default_raw_settings() {
        live.refresh(&settings);
    }
    let (preview_groups, dismiss_preview) = preview::install(&window, live.clone())?;
    let tray_host = Arc::new(quick_panel::DockTrayHost::default());
    let dismiss_preview = Rc::new(dismiss_preview);
    let weak = window.as_weak();
    let dismiss_drag = dismiss_preview.clone();
    window.on_begin_drag(move || dismiss_drag());
    window.on_move_app(move |source, target| {
        if let Some(window) = weak.upgrade() {
            if let Err(error) = reorder(&window, &source, &target) {
                eprintln!("Dock reorder failed: {error}");
            }
        }
    });
    menu::install(&window, managed, dismiss_preview.clone());
    let quick_panel =
        quick_panel::install(&window, move || dismiss_preview(), Arc::clone(&tray_host))?;
    update_clock(&window);
    let clock_timer = Timer::default();
    let weak_clock_window = window.as_weak();
    clock_timer.start(TimerMode::Repeated, Duration::from_secs(15), move || {
        if let Some(window) = weak_clock_window.upgrade() {
            update_clock(&window);
        }
    });
    window.window().with_winit_window(|native_window| {
        use slint::winit_030::winit::platform::windows::WindowExtWindows;
        native_window.set_skip_taskbar(true);
    });
    let activation_panel = Rc::downgrade(&quick_panel);
    window.on_activate_app(move |key| {
        let Some(item) = read_items(None)
            .into_iter()
            .find(|item| item_key(&item.app) == key.as_str())
        else {
            return;
        };
        if let Some(hwnd) = item.app.hwnd {
            let _ = ethra_win32::alttab::switch_to_window(hwnd);
        } else {
            // Explicit Run app again bypasses restoration. A normal click on
            // a dormant executable pin may belong to a running tray app.
            if let Some(panel) = activation_panel.upgrade() {
                if panel.borrow_mut().restore_pin(key.as_str(), &item.app, managed) {
                    return;
                }
            }
            menu::launch(&item.app, managed);
        }
    });
    window.on_open_start_menu(|| {
        if let Err(error) = ethra_win32::notifications::open_start_menu() {
            eprintln!("Dock couldn't open Windows Start menu: {error}");
        }
    });
    window.on_toggle_pin(|key| {
        let items = read_items(None);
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
    let initial_monitor = get_target_monitor_rect(Some("primary"));
    window
        .window()
        .set_position(PhysicalPosition::new(initial_monitor.x, initial_monitor.y));
    window.show()?;
    if let Some(hwnd) = hwnd_from_handle(&window.window().window_handle()) {
        apply_overlay_styles(hwnd);
    }
    let native_owners = Rc::new(RefCell::new(NativeDockOwners::default()));
    let fatal_startup_error = Rc::new(RefCell::new(None::<String>));
    // Winit can reapply initial bounds. Verify three ticks after startup or
    // a width/DPI change, then skip all native calls until the next change.
    let geometry_timer = Timer::default();
    let geometry = live.clone();
    let mut takeover_pending = takeover_requested;
    let mut applied_width = 0;
    let mut rejected_width = None;
    let mut attempts = 0;
    let mut stable_ticks = 0;
    let weak_window = window.as_weak();
    let startup_owners = Rc::clone(&native_owners);
    let startup_error = Rc::clone(&fatal_startup_error);
    let marker_for_startup = marker.clone();
    let mut visibility = ethra_win32::window::ShellVisibilityGuard::default();
    geometry_timer.start(
        TimerMode::Repeated,
        Duration::from_millis(120),
        move || {
            let fail_if_owned = |message: String| {
                if startup_owners.borrow().taskbar.is_some() {
                    *startup_error.borrow_mut() = Some(message);
                    let _ = slint::quit_event_loop();
                }
            };
            let Some(window) = weak_window.upgrade() else {
                fail_if_owned("Dock window disappeared after takeover".into());
                return;
            };
            let Some(hwnd) = hwnd_from_handle(&window.window().window_handle())
                .filter(|hwnd| unsafe {
                    windows::Win32::UI::WindowsAndMessaging::IsWindow(Some(*hwnd)).as_bool()
                })
            else {
                fail_if_owned("Dock HWND unavailable after takeover".into());
                return;
            };
            visibility.tick(hwnd);
            // Shell popups can briefly own focus. Only reset the label for
            // Explorer's actual desktop or when the previous app has exited.
            let mut class = [0u16; 32];
            let n = unsafe { GetClassNameW(GetForegroundWindow(), &mut class) }.max(0) as usize;
            window.set_desktop_active(
                class[..n].iter().copied().eq("Progman".encode_utf16())
                    || class[..n].iter().copied().eq("WorkerW".encode_utf16()),
            );
            let mut tray_takeover = if takeover_pending {
                let Some(guard) = tray_host.prepare_takeover() else { return };
                Some(guard)
            } else {
                None
            };
            let logical = geometry.logical_width.load(Ordering::Relaxed);
            let requested = (logical as f32 * window.window().scale_factor()).round() as i32;
            // After a successful rollback, keep verifying the previous size
            // without resubmitting a rejected request on every timer tick.
            let width = if rejected_width == Some(requested) {
                applied_width
            } else {
                rejected_width = None;
                requested
            };
            let work_left = get_target_monitor_rect(Some("primary")).x + width;
            let work_area_matches = || startup_owners.borrow().taskbar.as_ref()
                .is_none_or(|lease| lease.work_area_left().ok() == Some(work_left));
            if applied_width == width && stable_ticks >= 3 {
                if work_area_matches() {
                    return;
                }
                // Explorer can recalculate the work area after an AppBar update.
                attempts = 0;
                stable_ticks = 0;
            }
            if applied_width == width && attempts >= 16 {
                return;
            }
            if applied_width != width {
                attempts = 0;
                stable_ticks = 0;
                let monitor = get_target_monitor_rect(Some("primary"));
                let monitor_rect = RECT {
                    left: monitor.x,
                    top: monitor.y,
                    right: monitor.x + monitor.width,
                    bottom: monitor.y + monitor.height,
                };
                let mut owners = startup_owners.borrow_mut();
                if let Some(appbar) = owners.appbar.as_mut() {
                    if let Err(error) = appbar.set_left_width(monitor_rect, width) {
                        eprintln!("Dock resize failed: {error}");
                        if let Err(error) = appbar.set_left_width(monitor_rect, applied_width) {
                            *startup_error.borrow_mut() = Some(format!("Dock rollback failed: {error}"));
                            let _ = slint::quit_event_loop();
                        } else {
                            rejected_width = Some(width);
                        }
                        return;
                    }
                }
                drop(owners);
                applied_width = width;
                if let (true, Some(marker), Ok(executable)) = (takeover_pending,
                    marker_for_startup.as_deref(),
                    std::env::current_exe(),
                ) {
                    takeover_pending = false;
                    let original_tray = quick_panel::native_taskbar_rect();
                    // Query the shell only after the protected takeover. A failed
                    // registration drops the lease before checking for rollback.
                    let takeover = TaskbarLease::acquire(marker, &executable)
                        .map_err(|error| error.to_string())
                        .and_then(|lease| {
                            let appbar = DockAppBar::register_left(hwnd, monitor_rect, width)?;
                            Ok(NativeDockOwners { appbar: Some(appbar), taskbar: Some(lease) })
                        });
                    match takeover {
                        Ok(owners) => {
                            if let Some(tray) = &mut tray_takeover {
                                tray.record_lease(original_tray);
                            }
                            *startup_owners.borrow_mut() = owners;
                        }
                        Err(error) if marker.exists() => {
                            let message = format!(
                                "taskbar rollback is incomplete; exiting so the watchdog can restore it: {error}"
                            );
                            eprintln!("{message}");
                            *startup_error.borrow_mut() = Some(message);
                            let _ = slint::quit_event_loop();
                            return;
                        }
                        Err(error) => eprintln!(
                            "Taskbar takeover failed; native taskbar remains visible: {error}"
                        ),
                    }
                }
            }

            attempts += 1;
            let positioned = position_dock_window(&window, width);
            if !work_area_matches() {
                if let Some(lease) = startup_owners.borrow().taskbar.as_ref() {
                    if let Err(error) = lease.set_work_area_left(work_left) {
                        eprintln!("Dock work area update failed: {error}");
                    }
                }
                stable_ticks = 0;
            } else if positioned {
                stable_ticks += 1;
            } else {
                stable_ticks = 0;
            }
            if attempts == 16 && stable_ticks < 3 {
                let message = format!("Dock position or work area did not stabilize at width {width}");
                eprintln!("{message}");
                fail_if_owned(message);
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
                    let items = read_items(Some(&live));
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
                            let groups_for_ui = Arc::clone(&preview_groups);
                            if slint::invoke_from_event_loop(move || {
                                queued_for_ui.store(false, Ordering::Release);
                                if let Some(window) = weak_for_ui.upgrade() {
                                    if let Ok(mut slot) = latest_for_ui.lock() {
                                        if let Some(items) = slot.take() {
                                            preview::update_groups(&groups_for_ui, &items);
                                            let mut entries: Vec<_> =
                                                items.into_iter().map(to_entry).collect();
                                            // Compare identities, not row positions: focus, pinning
                                            // and reorder all change the model without a launch.
                                            let previous = window.get_apps();
                                            if window.get_snapshot_ready() {
                                                for entry in &mut entries {
                                                    entry.launching = entry.running && !previous.iter()
                                                        .any(|old| old.running && old.key == entry.key);
                                                }
                                            }
                                            window.set_snapshot_ready(true);
                                            let animate = entries.iter().any(|entry| entry.launching);
                                            let order: Vec<_> = window
                                                .get_apps()
                                                .iter()
                                                .filter(|e| !e.pinned)
                                                .map(|e| e.key.to_string())
                                                .collect();
                                            let start = entries.partition_point(|e| e.pinned);
                                            retain_order(&mut entries[start..], &order, |e| {
                                                e.key.as_str()
                                            });
                                            display_entries(&window, entries);
                                            if animate {
                                                window.invoke_play_launch();
                                            }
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
    quick_panel.borrow_mut().stop_native_tray();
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
    drop(quick_panel);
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
