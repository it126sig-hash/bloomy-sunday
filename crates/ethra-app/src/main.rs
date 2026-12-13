slint::include_modules!();

pub mod event_sink;

use ethra_win32::window::{
    apply_overlay_styles, begin_window_drag, hwnd_from_handle, set_click_through,
};
use ethra_core::window::{WindowControlError, WindowId};
use ethra_win32::window_controller::Win32WindowController;
use ethra_core::types::RgbaImageData;
use event_sink::{SlintEventRouter, SlintEventSink, UnregisteredEventBehavior};
use slint::winit_030::WinitWindowAccessor;
use slint::{ComponentHandle, Image, PhysicalPosition, Rgba8Pixel, SharedPixelBuffer};
use std::error::Error;
use std::time::Duration;
use tray_icon::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem};
use tray_icon::{Icon, TrayIcon, TrayIconBuilder};
use windows::Win32::Graphics::Dwm::{
    DwmSetWindowAttribute, DWMSBT_MAINWINDOW, DWMWA_SYSTEMBACKDROP_TYPE,
};

fn apply_mica(window: &EthraPocControlWindow) {
    if let Some(hwnd) = hwnd_from_handle(&window.window().window_handle()) {
        unsafe {
            let backdrop_type = DWMSBT_MAINWINDOW.0;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_SYSTEMBACKDROP_TYPE,
                &backdrop_type as *const i32 as _,
                std::mem::size_of_val(&backdrop_type) as u32,
            );
        }
    }
}

fn rgba_preview_sample() -> RgbaImageData {
    let width = 32;
    let height = 24;
    let mut rgba = Vec::with_capacity((width * height * 4) as usize);

    for y in 0..height {
        for x in 0..width {
            let alpha = ((x * 11 + y * 17) % 256) as u8;
            let (red, green, blue) = if x < width / 2 {
                (70 + (y * 4) as u8, 120, 240)
            } else {
                (240, 90 + (y * 5) as u8, 70)
            };
            rgba.extend_from_slice(&[red, green, blue, alpha]);
        }
    }

    RgbaImageData {
        width,
        height,
        rgba,
    }
}

fn rgba_to_slint_image(data: &RgbaImageData) -> Image {
    let buffer = SharedPixelBuffer::<Rgba8Pixel>::clone_from_slice(
        &data.rgba,
        data.width,
        data.height,
    );
    Image::from_rgba8(buffer)
}

fn apply_click_through(window: &EthraPocOverlayWindow, click_through: bool) {
    window.window().with_winit_window(|native_window| {
        use slint::winit_030::winit::platform::windows::WindowExtWindows;

        native_window.set_skip_taskbar(true);
        let _ = native_window.set_cursor_hittest(!click_through);
    });

    if let Some(hwnd) = hwnd_from_handle(&window.window().window_handle()) {
        apply_overlay_styles(hwnd);
        set_click_through(hwnd, click_through);
    }
}

fn schedule_native_setup(window: slint::Weak<EthraPocOverlayWindow>) {
    for delay_ms in [50_u64, 300, 1000] {
        let weak_window = window.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(delay_ms));
            let _ = slint::invoke_from_event_loop(move || {
                if let Some(window) = weak_window.upgrade() {
                    window
                        .window()
                        .set_position(PhysicalPosition::new(900, 100));
                    let click_through = window.get_click_through();
                    apply_click_through(&window, click_through);
                }
            });
        });
    }
}

fn schedule_mica_setup(window: slint::Weak<EthraPocControlWindow>) {
    for delay_ms in [50_u64, 300, 1000] {
        let weak_window = window.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(delay_ms));
            let _ = slint::invoke_from_event_loop(move || {
                if let Some(window) = weak_window.upgrade() {
                    apply_mica(&window);
                }
            });
        });
    }
}

fn create_tray_icon() -> Result<TrayIcon, Box<dyn Error>> {
    let mut rgba = vec![0_u8; 32 * 32 * 4];
    for y in 0..32 {
        for x in 0..32 {
            let offset = (y * 32 + x) * 4;
            let dx = x as i32 - 16;
            let dy = y as i32 - 16;
            if dx * dx + dy * dy <= 15 * 15 {
                rgba[offset..offset + 4].copy_from_slice(&[91, 110, 225, 255]);
            }
            if (10..22).contains(&x) && (10..22).contains(&y) {
                rgba[offset..offset + 4].copy_from_slice(&[255, 255, 255, 255]);
            }
        }
    }
    let icon = Icon::from_rgba(rgba, 32, 32)?;
    let build_tray_icon = || -> Result<TrayIcon, Box<dyn Error>> {
        let show_controls = MenuItem::with_id("show-controls", "Show Controls", true, None);
        let separator = PredefinedMenuItem::separator();
        let quit = MenuItem::with_id("quit", "Quit PoC", true, None);
        let menu = Menu::with_items(&[&show_controls, &separator, &quit])?;

        Ok(TrayIconBuilder::new()
            .with_tooltip("ETHRA Slint PoC")
            .with_icon(icon.clone())
            .with_menu(Box::new(menu))
            .build()?)
    };

    let tray_icon = build_tray_icon()?;
    if let Err(first_error) = tray_icon.set_icon(Some(icon.clone())) {
        eprintln!(
            "Tray icon registration check failed after initial add: {first_error}; retrying once"
        );
        drop(tray_icon);

        let retry_icon = build_tray_icon()?;
        if let Err(retry_error) = retry_icon.set_icon(Some(icon)) {
            eprintln!(
                "Tray icon registration retry failed: {retry_error}; keeping the PoC running"
            );
        } else {
            eprintln!("Tray icon registration verified after retry");
        }
        return Ok(retry_icon);
    }

    eprintln!("Tray icon registration verified");
    Ok(tray_icon)
}

struct WindowRegistrationGuard<'a> {
    controller: &'a Win32WindowController,
    registered: Vec<WindowId>,
}

impl<'a> WindowRegistrationGuard<'a> {
    fn new(controller: &'a Win32WindowController) -> Self {
        Self {
            controller,
            registered: Vec::new(),
        }
    }

    fn register(&mut self, id: WindowId, hwnd: isize) -> Result<(), WindowControlError> {
        self.controller.register_window(id.clone(), hwnd)?;
        self.registered.push(id);
        Ok(())
    }

    fn finish(&mut self) -> Result<(), std::io::Error> {
        let mut errors = Vec::new();
        let mut failed = Vec::new();
        while let Some(id) = self.registered.pop() {
            if let Err(error) = self.controller.unregister_window(&id) {
                errors.push(format!("{}: {error}", id.as_str()));
                failed.push(id);
            }
        }
        self.registered.extend(failed.into_iter().rev());
        if errors.is_empty() {
            Ok(())
        } else {
            Err(std::io::Error::other(errors.join("; ")))
        }
    }
}

impl Drop for WindowRegistrationGuard<'_> {
    fn drop(&mut self) {
        if let Err(error) = self.finish() {
            use std::io::Write;
            let _ = writeln!(
                std::io::stderr().lock(),
                "Window registration cleanup failed: {error}"
            );
        }
    }
}

fn main() -> Result<(), Box<dyn Error>> {
    slint::BackendSelector::new()
        .backend_name("winit".into())
        .renderer_name("software".into())
        .select()?;

    let controls = EthraPocControlWindow::new()?;
    let overlay = EthraPocOverlayWindow::new()?;

    let event_router = SlintEventRouter::new(UnregisteredEventBehavior::Log);
    let dispatch_router = event_router.clone();
    let _event_sink = SlintEventSink::new(move |name, payload| {
        dispatch_router.dispatch(name, payload);
    });

    controls.set_click_through(true);
    overlay.set_click_through(true);

    let controls_weak = controls.as_weak();
    let overlay_weak = overlay.as_weak();
    controls.on_toggle_click_through(move || {
        if let (Some(controls), Some(overlay)) = (controls_weak.upgrade(), overlay_weak.upgrade()) {
            let click_through = controls.get_click_through();
            overlay.set_click_through(click_through);
            apply_click_through(&overlay, click_through);
        }
    });

    let controls_drag = controls.as_weak();
    controls.on_begin_window_drag(move || {
        if let Some(controls) = controls_drag.upgrade() {
            if let Some(hwnd) = hwnd_from_handle(&controls.window().window_handle()) {
                begin_window_drag(hwnd);
            }
        }
    });

    let controls_for_menu = controls.as_weak();
    MenuEvent::set_event_handler(Some(move |event: MenuEvent| {
        let menu_id = event.id().as_ref().to_owned();
        let controls = controls_for_menu.clone();
        let _ = slint::invoke_from_event_loop(move || match menu_id.as_str() {
            "show-controls" => {
                if let Some(controls) = controls.upgrade() {
                    let _ = controls.window().show();
                    controls.window().with_winit_window(|native_window| {
                        native_window.set_visible(true);
                        native_window.focus_window();
                    });
                }
            }
            "quit" => {
                let _ = slint::quit_event_loop();
            }
            _ => {}
        });
    }));
    let _tray_icon = match create_tray_icon() {
        Ok(tray_icon) => Some(tray_icon),
        Err(error) => {
            eprintln!("Tray icon creation failed: {error}; keeping the PoC running");
            None
        }
    };

    let rgba_preview = rgba_preview_sample();
    controls.set_rgba_preview(rgba_to_slint_image(&rgba_preview));

    controls.show()?;
    overlay.show()?;
    let window_controller = Win32WindowController::new();
    let controls_hwnd = hwnd_from_handle(&controls.window().window_handle())
        .ok_or("could not obtain controls HWND")?;
    let overlay_hwnd = hwnd_from_handle(&overlay.window().window_handle())
        .ok_or("could not obtain overlay HWND")?;
    let mut registered_windows = WindowRegistrationGuard::new(&window_controller);
    registered_windows.register(WindowId::from("controls"), controls_hwnd.0 as isize)?;
    registered_windows.register(WindowId::from("overlay"), overlay_hwnd.0 as isize)?;
    schedule_mica_setup(controls.as_weak());
    schedule_native_setup(overlay.as_weak());

    let event_loop_result = slint::run_event_loop();
    let cleanup_result = registered_windows.finish();
    match (event_loop_result, cleanup_result) {
        (Ok(()), Ok(())) => Ok(()),
        (Err(event_error), Ok(())) => Err(Box::new(event_error)),
        (Ok(()), Err(cleanup_error)) => Err(Box::new(cleanup_error)),
        (Err(event_error), Err(cleanup_error)) => Err(Box::new(std::io::Error::other(
            format!("{event_error}; window registration cleanup also failed: {cleanup_error}"),
        ))),
    }
}
