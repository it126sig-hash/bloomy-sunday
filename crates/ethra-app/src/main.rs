slint::include_modules!();

use ethra_win32::window::{
    apply_overlay_styles, begin_window_drag, hwnd_from_handle, set_click_through,
};
use slint::winit_030::WinitWindowAccessor;
use slint::{ComponentHandle, PhysicalPosition};
use std::time::Duration;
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

fn main() -> Result<(), slint::PlatformError> {
    slint::BackendSelector::new()
        .backend_name("winit".into())
        .renderer_name("software".into())
        .select()?;

    let controls = EthraPocControlWindow::new()?;
    let overlay = EthraPocOverlayWindow::new()?;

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

    controls.show()?;
    overlay.show()?;
    schedule_mica_setup(controls.as_weak());
    schedule_native_setup(overlay.as_weak());

    slint::run_event_loop()
}
