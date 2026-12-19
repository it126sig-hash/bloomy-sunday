use crate::{DockEntry, DockWindow};
use slint::{CloseRequestResponse, ComponentHandle, Image, Model, ModelRc, SharedString, VecModel};
use std::error::Error;
use std::rc::Rc;

fn fixture_entry(key: &str, name: &str, glyph: &str, running: bool) -> DockEntry {
    DockEntry {
        key: SharedString::from(key),
        name: SharedString::from(name),
        glyph: SharedString::from(glyph),
        icon: Image::default(),
        has_icon: false,
        pinned: true,
        running,
        focused: false,
    }
}

pub fn run() -> Result<(), Box<dyn Error>> {
    let window = DockWindow::new()?;
    let apps = Rc::new(VecModel::from(vec![
        fixture_entry("explorer", "Explorer", "E", true),
        fixture_entry("edge", "Edge", "E", false),
        fixture_entry("notepad", "Notepad", "N", false),
    ]));
    window.set_apps(ModelRc::from(apps.clone()));

    window.on_activate_app(|key| {
        eprintln!("Dock fixture activate: {key}");
    });

    window.on_toggle_pin(move |key| {
        for row in 0..apps.row_count() {
            if let Some(mut app) = apps.row_data(row) {
                if app.key == key {
                    app.pinned = !app.pinned;
                    apps.set_row_data(row, app);
                    break;
                }
            }
        }
    });

    window.on_close_requested(|| {
        let _ = slint::quit_event_loop();
    });
    window.window().on_close_requested(|| {
        let _ = slint::quit_event_loop();
        CloseRequestResponse::HideWindow
    });

    window.run()?;
    Ok(())
}
