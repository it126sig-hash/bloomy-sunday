use crate::NotchWindow;
use ethra_win32::window::{apply_overlay_styles, get_monitor_rect, hwnd_from_handle};
use slint::winit_030::WinitWindowAccessor;
use slint::{ComponentHandle, PhysicalPosition};
use std::error::Error;

pub fn run() -> Result<(), Box<dyn Error>> {
    let window = NotchWindow::new()?;
    let bounds = get_monitor_rect(None);
    let width = window.window().size().width as i32;
    window.window().set_position(PhysicalPosition::new(
        bounds.x + (bounds.width - width) / 2,
        bounds.y,
    ));

    window.window().with_winit_window(|native_window| {
        use slint::winit_030::winit::platform::windows::WindowExtWindows;
        native_window.set_skip_taskbar(true);
    });

    window.show()?;
    if let Some(hwnd) = hwnd_from_handle(&window.window().window_handle()) {
        apply_overlay_styles(hwnd);
    }

    window.on_toggle_expanded({
        let weak = window.as_weak();
        move || {
            if let Some(window) = weak.upgrade() {
                let height = if window.get_expanded() { 380 } else { 76 };
                window.window().set_size(slint::PhysicalSize::new(720, height));
            }
        }
    });

    slint::run_event_loop()?;
    Ok(())
}
