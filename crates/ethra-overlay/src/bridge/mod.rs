pub mod alttab;
pub mod controls;

use crate::OverlayWindow;
use ethra_win32::window::{hwnd_from_handle, set_click_through};
use slint::ComponentHandle;

/// Keep the overlay click-through whenever no interactive panel is open.
pub fn sync_overlay_click_through(ui: &OverlayWindow) {
    let interactive = ui.get_alttab_open() || ui.get_controls_visible();
    if let Some(hwnd) = hwnd_from_handle(&ui.window().window_handle()) {
        set_click_through(hwnd, !interactive);
    }
}
