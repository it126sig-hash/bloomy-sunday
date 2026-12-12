pub mod alttab;
pub mod controls;

use crate::OverlayWindow;
use ethra_win32::window::{
    get_monitor_rect, hwnd_from_handle, position_overlay_on_monitor, set_click_through,
};
use slint::{ComponentHandle, PhysicalPosition, PhysicalSize};

/// Resize and position the Slint `OverlayWindow` to cover the target monitor completely.
pub fn sync_overlay_window_bounds(ui: &OverlayWindow, target_display: Option<&str>) {
    let rect = get_monitor_rect(target_display);
    ui.window()
        .set_position(PhysicalPosition::new(rect.x, rect.y));
    ui.window().set_size(PhysicalSize::new(
        rect.width.max(1) as u32,
        rect.height.max(1) as u32,
    ));
    if let Some(hwnd) = hwnd_from_handle(&ui.window().window_handle()) {
        position_overlay_on_monitor(hwnd, target_display);
    }
}

/// Keep the overlay click-through whenever no interactive panel is open.
pub fn sync_overlay_click_through(ui: &OverlayWindow) {
    let interactive = ui.get_alttab_open() || ui.get_controls_visible();
    if let Some(hwnd) = hwnd_from_handle(&ui.window().window_handle()) {
        set_click_through(hwnd, !interactive);
    }
}
