#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bridge;
mod models;

use ethra_core::settings::{default_settings_path, load_settings, watch_settings_file};
use slint::{ComponentHandle, SharedString, Timer, TimerMode};
use std::sync::Arc;
use std::time::Duration;

slint::include_modules!();

fn main() -> Result<(), Box<dyn std::error::Error>> {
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

    // The native window is created lazily by the event loop, so (re)apply the native setup
    // (taskbar skip, bounds, click-through) a few times shortly after it starts.
    for delay_ms in [50u64, 300, 1000] {
        let weak_native = ui.as_weak();
        let disp = initial_settings.overlay_display.clone();
        let timer = Timer::default();
        timer.start(
            TimerMode::SingleShot,
            Duration::from_millis(delay_ms),
            move || {
                if let Some(ui) = weak_native.upgrade() {
                    bridge::setup_native_window(&ui, Some(&disp));
                }
            },
        );
        std::mem::forget(timer);
    }

    // Isolated rendering benchmark: this mode deliberately skips keyboard and mouse
    // hooks so it can profile the panel while another Bloom instance is running.
    if std::env::args().any(|arg| arg == "--perf-smoke") {
        ui.set_alttab_position(SharedString::from(initial_settings.alttab_position.as_str()));
        ui.set_alttab_empty_message(SharedString::from("Rendering performance profile"));
        ui.set_alttab_open(true);
        bridge::sync_overlay_click_through(&ui);

        let weak = ui.as_weak();
        let timer = Timer::default();
        timer.start(TimerMode::Repeated, Duration::from_millis(200), move || {
            if let Some(ui) = weak.upgrade() {
                ui.set_alttab_open(!ui.get_alttab_open());
                bridge::sync_overlay_click_through(&ui);
            }
        });
        std::mem::forget(timer);

        let exit_timer = Timer::default();
        exit_timer.start(TimerMode::SingleShot, Duration::from_secs(30), || {
            let _ = slint::quit_event_loop();
        });
        std::mem::forget(exit_timer);

        ui.run()?;
        return Ok(());
    }

    let mut alttab_hooks = bridge::alttab::init_alttab_bridge(&ui, &initial_settings)?;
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

    let ui_result = ui.run();
    let hooks_result = alttab_hooks.shutdown();
    match (ui_result, hooks_result) {
        (Ok(()), Ok(())) => Ok(()),
        (Err(ui_error), Ok(())) => Err(Box::new(ui_error)),
        (Ok(()), Err(hooks_error)) => Err(Box::new(hooks_error)),
        (Err(ui_error), Err(hooks_error)) => Err(Box::new(std::io::Error::other(format!(
            "Slint event loop failed: {ui_error}; Alt+Tab hook shutdown failed: {hooks_error}"
        )))),
    }
}
