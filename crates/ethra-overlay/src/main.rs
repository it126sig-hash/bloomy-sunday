#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bridge;
mod models;

use ethra_core::settings::{default_settings_path, load_settings, watch_settings_file};
use ethra_win32::window::{apply_overlay_styles, hwnd_from_handle, set_click_through};
use slint::{ComponentHandle, SharedString, Timer, TimerMode};
use std::sync::Arc;
use std::time::Duration;

slint::include_modules!();

fn main() -> Result<(), slint::PlatformError> {
    // Ensure STA/OLE is initialized on the main thread before Slint/winit creates windows.
    unsafe {
        let _ = windows::Win32::System::Ole::OleInitialize(None);
    }

    // OpenGL (femtovg) swapchains lose per-pixel alpha on Windows after a resize, which
    // renders the transparent overlay as a black screen. The software renderer keeps alpha.
    slint::BackendSelector::new()
        .backend_name("winit".into())
        .renderer_name("software".into())
        .select()?;

    let ui = OverlayWindow::new()?;
    ui.show()?;

    let settings_path = default_settings_path();
    let initial_settings = settings_path
        .as_deref()
        .map(load_settings)
        .unwrap_or_default();

    if let Some(hwnd) = hwnd_from_handle(&ui.window().window_handle()) {
        apply_overlay_styles(hwnd);
        set_click_through(hwnd, true);
    }
    bridge::sync_overlay_window_bounds(&ui, Some(&initial_settings.overlay_display));

    // Re-apply bounds once the winit event loop is running so winit doesn't revert initial size.
    {
        let weak_bounds = ui.as_weak();
        let disp = initial_settings.overlay_display.clone();
        let timer = Timer::default();
        timer.start(TimerMode::SingleShot, Duration::from_millis(50), move || {
            if let Some(ui) = weak_bounds.upgrade() {
                bridge::sync_overlay_window_bounds(&ui, Some(&disp));
            }
        });
        std::mem::forget(timer);
    }

    bridge::alttab::init_alttab_bridge(&ui, &initial_settings);
    bridge::controls::init_controls_bridge(&ui, &initial_settings);

    if std::env::args().any(|a| a == "--splash") {
        ui.set_splash_status(SharedString::from("Starting ETHRA..."));
        ui.set_splash_visible(true);
        let weak_splash = ui.as_weak();
        let timer = Timer::default();
        timer.start(TimerMode::SingleShot, Duration::from_millis(1800), move || {
            if let Some(ui) = weak_splash.upgrade() {
                ui.set_splash_visible(false);
            }
        });
        std::mem::forget(timer);
    }

    if let Some(path) = settings_path {
        let weak = ui.as_weak();
        watch_settings_file(
            path,
            Arc::new(move |updated| {
                let w = weak.clone();
                let _ = slint::invoke_from_event_loop(move || {
                    if let Some(ui) = w.upgrade() {
                        bridge::alttab::apply_settings_to_ui(&ui, &updated);
                        bridge::controls::apply_controls_settings(&ui, &updated);
                    }
                });
            }),
        );
    }

    ui.run()
}
