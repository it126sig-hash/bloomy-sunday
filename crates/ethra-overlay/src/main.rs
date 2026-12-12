#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bridge;
mod models;

use ethra_win32::window::{
    apply_overlay_styles, hwnd_from_handle, position_overlay_on_monitor, set_click_through,
};
use slint::ComponentHandle;

slint::include_modules!();

fn main() -> Result<(), slint::PlatformError> {
    let ui = OverlayWindow::new()?;
    ui.show()?;

    if let Some(hwnd) = hwnd_from_handle(&ui.window().window_handle()) {
        apply_overlay_styles(hwnd);
        position_overlay_on_monitor(hwnd, Some("primary"));
        set_click_through(hwnd, true);
    }

    bridge::alttab::init_alttab_bridge(&ui);

    ui.run()
}
