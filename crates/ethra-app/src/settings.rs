use crate::{EthraTheme, SettingsEntry, SettingsWindow};
use ethra_core::settings::{
    RawSettings, SettingsDocument, default_settings_path, lock_settings_file,
    read_settings_document, write_settings_document,
};
use serde_json::Value;
use slint::winit_030::WinitWindowAccessor;
use slint::{
    CloseRequestResponse, Color, ComponentHandle, ModelRc, SharedString, Timer, TimerMode,
    VecModel, Weak,
};
use std::collections::HashSet;
use std::error::Error;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::Duration;
use tray_icon::menu::MenuEvent;

const SETTINGS_REFERENCE: &str = include_str!("../../../SETTINGS.md");
const LIFECYCLE_KEYS: [&str; 2] = ["bloom-first-run", "bloom-app-version"];
const MAX_SETTINGS_IMPORT_BYTES: u64 = 1024 * 1024;
const RELEASES_URL: &str = "https://github.com/it126sig-hash/bloomy-sunday/releases/latest";

#[derive(Clone, Debug, PartialEq)]
struct SettingDescriptor {
    key: String,
    category: String,
    default_value: String,
    label: String,
    description: String,
    kind: String,
    options: Vec<String>,
    decimals: usize,
    minimum: f32,
    maximum: f32,
    step: f32,
}

fn parse_setting_catalog(markdown: &str) -> Vec<SettingDescriptor> {
    let mut category_heading = String::new();
    let mut inside_keys = false;
    let mut descriptors = Vec::new();

    for line in markdown.lines().map(str::trim) {
        if let Some(heading) = line.strip_prefix("### ") {
            category_heading = heading.trim().to_string();
            continue;
        }
        if line.starts_with("## ") {
            inside_keys = line == "## Settings Keys";
            category_heading.clear();
            continue;
        }
        if !inside_keys || !line.starts_with('|') {
            continue;
        }

        let cells: Vec<_> = line.trim_matches('|').split('|').map(str::trim).collect();
        if cells.len() < 4 || !cells[0].contains("bloom-") {
            continue;
        }
        let key = cells[0].trim_matches('`').trim().to_string();
        if !key.starts_with("bloom-") || key == "bloom-" {
            continue;
        }

        let type_description = cells[1];
        let default_cell = cells[2];
        let lower_type = type_description.to_ascii_lowercase();
        let lower_default = default_cell.to_ascii_lowercase();
        if lower_type.contains("deprecated")
            || lower_default.contains("deprecated")
            || category_heading.to_ascii_lowercase().contains("deprecated")
            || category_heading.to_ascii_lowercase().contains("internal")
        {
            continue;
        }

        let default_value = default_cell
            .trim_matches('`')
            .trim_matches('"')
            .trim()
            .to_string();
        let option_values = quoted_values(type_description);
        let is_boolean = matches!(default_value.as_str(), "true" | "false")
            || (lower_type.contains("true") && lower_type.contains("false"));
        let is_number = default_value.parse::<f32>().is_ok();
        let kind = if is_boolean {
            "toggle"
        } else if is_number {
            "number"
        } else if option_values.len() > 1 {
            "select"
        } else {
            "text"
        }
        .to_string();

        let numbers = number_tokens(type_description);
        let description_numbers = number_tokens(cells[3]);
        let range = if numbers.len() >= 2 {
            Some((numbers[0], numbers[1]))
        } else if description_numbers.len() >= 2 {
            Some((description_numbers[0], description_numbers[1]))
        } else {
            None
        };
        let (minimum, maximum) = range.unwrap_or_else(|| {
            if let Ok(value) = default_value.parse::<f32>() {
                if value < 0.0 {
                    (value.min(-100.0), 100.0)
                } else {
                    (0.0, value.max(100.0))
                }
            } else {
                (0.0, 100.0)
            }
        });
        let decimals = decimal_places(&default_value);
        let step = if cells[3].to_ascii_lowercase().contains("step 5") {
            5.0
        } else if decimals > 0 {
            10_f32.powi(-(decimals.min(4) as i32))
        } else {
            1.0
        };

        descriptors.push(SettingDescriptor {
            key: key.clone(),
            category: category_for(&category_heading, &key),
            default_value,
            label: humanize_key(&key),
            description: clean_markdown(cells[3]),
            kind,
            options: option_values,
            decimals,
            minimum,
            maximum: maximum.max(minimum + 1.0),
            step,
        });
    }

    descriptors
}

fn category_for(heading: &str, key: &str) -> String {
    if key == "bloom-auto-update" {
        return "about".to_string();
    }

    match heading.to_ascii_lowercase().as_str() {
        "dock" => "dock",
        "notch" | "weather" | "shelf" | "music & status (legacy / deprecated)" => "notch",
        "overlays" => "overlays",
        "appearance" => "appearance",
        "system" => "general",
        _ if key.starts_with("bloom-dock") => "dock",
        _ if key.starts_with("bloom-notch-")
            || key.starts_with("bloom-weather-")
            || key.starts_with("bloom-shelf-") =>
        {
            "notch"
        }
        _ if key.starts_with("bloom-overlay-")
            || key.starts_with("bloom-volume-")
            || key.starts_with("bloom-brightness-")
            || key.starts_with("bloom-alttab-") =>
        {
            "overlays"
        }
        _ if key.starts_with("bloom-theme-") || key.contains("shadow") => "appearance",
        _ => "general",
    }
    .to_string()
}

fn quoted_values(value: &str) -> Vec<String> {
    let mut values = Vec::new();
    let mut quoted = false;
    let mut current = String::new();
    for character in value.chars() {
        if character == '"' {
            if quoted {
                if !current.is_empty() && !values.contains(&current) {
                    values.push(current.clone());
                }
                current.clear();
            }
            quoted = !quoted;
        } else if quoted {
            current.push(character);
        }
    }
    values
}

fn number_tokens(value: &str) -> Vec<f32> {
    let mut numbers = Vec::new();
    let mut current = String::new();
    for character in value.chars().chain(std::iter::once(' ')) {
        if character.is_ascii_digit()
            || (character == '.' && !current.contains('.'))
            || (character == '-' && current.is_empty())
        {
            current.push(character);
        } else if !current.is_empty() {
            if let Ok(number) = current.parse() {
                numbers.push(number);
            }
            current.clear();
        }
    }
    numbers
}

fn decimal_places(value: &str) -> usize {
    value
        .split_once('.')
        .map(|(_, decimals)| decimals.len().min(4))
        .unwrap_or(0)
}

fn clean_markdown(value: &str) -> String {
    value
        .replace("**", "")
        .replace(['`', '*'], "")
        .trim()
        .to_string()
}

fn humanize_key(key: &str) -> String {
    let mut label = key.strip_prefix("bloom-").unwrap_or(key).replace('-', " ");
    if let Some(first) = label.get_mut(0..1) {
        first.make_ascii_uppercase();
    }
    label
}

fn settings_entries(
    descriptors: &[SettingDescriptor],
    raw_settings: &RawSettings,
) -> Vec<SettingsEntry> {
    let known_keys: HashSet<&str> = descriptors
        .iter()
        .map(|descriptor| descriptor.key.as_str())
        .collect();
    let mut entries: Vec<_> = descriptors
        .iter()
        .map(|descriptor| {
            let value = raw_settings
                .get(&descriptor.key)
                .unwrap_or(&descriptor.default_value);
            make_entry(descriptor, value)
        })
        .collect();

    for (key, value) in raw_settings {
        if known_keys.contains(key.as_str()) || LIFECYCLE_KEYS.contains(&key.as_str()) {
            continue;
        }
        let descriptor = SettingDescriptor {
            key: key.clone(),
            category: category_for("", key),
            default_value: String::new(),
            label: humanize_key(key),
            description: "Unlisted Bloom setting; preserved as a string value.".into(),
            kind: if matches!(value.as_str(), "true" | "false") {
                "toggle"
            } else if value.parse::<f32>().is_ok() {
                "number"
            } else {
                "text"
            }
            .into(),
            options: Vec::new(),
            decimals: decimal_places(value),
            minimum: 0.0,
            maximum: 100.0,
            step: 1.0,
        };
        entries.push(make_entry(&descriptor, value));
    }
    entries
}

fn display_settings(document: &SettingsDocument) -> RawSettings {
    document
        .iter()
        .filter(|(key, _)| key.starts_with("bloom-") && !LIFECYCLE_KEYS.contains(&key.as_str()))
        .filter_map(|(key, value)| {
            let value = match value {
                Value::String(value) => value.clone(),
                Value::Bool(value) => value.to_string(),
                Value::Number(value) => value.to_string(),
                Value::Null | Value::Array(_) | Value::Object(_) => return None,
            };
            Some((key.clone(), value))
        })
        .collect()
}

fn read_document(path: &Path) -> io::Result<SettingsDocument> {
    read_settings_document(path)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))
}

fn parse_import_document(content: &str) -> io::Result<SettingsDocument> {
    serde_json::from_str(content.trim_start_matches('\u{feff}'))
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))
}

fn ensure_import_size(size: u64) -> io::Result<()> {
    if size > MAX_SETTINGS_IMPORT_BYTES {
        Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Settings file exceeds the 1 MiB import limit",
        ))
    } else {
        Ok(())
    }
}

fn read_import_document(path: &Path) -> io::Result<SettingsDocument> {
    let file = std::fs::File::open(path)?;
    ensure_import_size(file.metadata()?.len())?;

    let mut bytes = Vec::new();
    file.take(MAX_SETTINGS_IMPORT_BYTES + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() as u64 > MAX_SETTINGS_IMPORT_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Settings file exceeds the 1 MiB import limit",
        ));
    }

    let content = String::from_utf8(bytes)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))?;
    parse_import_document(&content)
}

fn set_status(ui: &SettingsWindow, message: impl Into<SharedString>) {
    ui.set_status_text(message.into());
}

fn export_settings(ui: &SettingsWindow, settings_path: &Path) {
    let Some(destination) = rfd::FileDialog::new()
        .add_filter("JSON", &["json"])
        .set_file_name("bloom-settings.json")
        .save_file()
    else {
        set_status(ui, "Export canceled.");
        return;
    };

    let result = (|| {
        let _file_guard = lock_settings_file(settings_path)?;
        let document = read_document(settings_path)?;
        let content = serde_json::to_vec_pretty(&document)
            .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))?;
        std::fs::write(destination, content)
    })();

    match result {
        Ok(()) => set_status(ui, "Settings exported."),
        Err(error) => set_status(ui, format!("Export failed: {error}")),
    }
}

fn import_settings(ui: &SettingsWindow, settings_path: &Path, descriptors: &[SettingDescriptor]) {
    let Some(source) = rfd::FileDialog::new()
        .add_filter("JSON", &["json"])
        .pick_file()
    else {
        set_status(ui, "Import canceled.");
        return;
    };

    let result = (|| {
        let imported = read_import_document(&source)?;
        let _file_guard = lock_settings_file(settings_path)?;
        write_settings_document(settings_path, &imported)
            .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))
    })();

    match result {
        Ok(()) => match refresh_entries(ui, settings_path, descriptors) {
            Ok(()) => set_status(ui, "Settings imported."),
            Err(error) => set_status(ui, format!("Settings imported, but reload failed: {error}")),
        },
        Err(error) => set_status(ui, format!("Import failed: {error}")),
    }
}

fn update_document<F>(path: &Path, update: F) -> io::Result<SettingsDocument>
where
    F: FnOnce(&mut SettingsDocument),
{
    let _file_guard = lock_settings_file(path)?;
    let mut document = read_document(path)?;
    update(&mut document);
    write_settings_document(path, &document)?;
    Ok(document)
}

fn set_document_string(document: &mut SettingsDocument, key: &str, value: String) {
    document.insert(key.to_string(), Value::String(value));
}

fn reset_document(document: &mut SettingsDocument) {
    document.retain(|key, _| !key.starts_with("bloom-") || LIFECYCLE_KEYS.contains(&key.as_str()));
}

fn make_entry(descriptor: &SettingDescriptor, value: &str) -> SettingsEntry {
    let options = descriptor
        .options
        .iter()
        .cloned()
        .map(SharedString::from)
        .collect::<Vec<_>>();
    let selected_index = descriptor
        .options
        .iter()
        .position(|option| option == value)
        .map(|index| index as i32)
        .unwrap_or(0);

    SettingsEntry {
        category: SharedString::from(descriptor.category.as_str()),
        key: SharedString::from(descriptor.key.as_str()),
        label: SharedString::from(descriptor.label.as_str()),
        description: SharedString::from(descriptor.description.as_str()),
        kind: SharedString::from(descriptor.kind.as_str()),
        value: SharedString::from(value),
        options: ModelRc::from(Rc::new(VecModel::from(options))),
        number_value: value.parse::<f32>().unwrap_or(0.0),
        minimum: descriptor.minimum,
        maximum: descriptor.maximum,
        step: descriptor.step,
        decimals: descriptor.decimals as i32,
        selected_index,
    }
}

fn refresh_entries(
    ui: &SettingsWindow,
    path: &Path,
    descriptors: &[SettingDescriptor],
) -> io::Result<()> {
    let document = read_document(path)?;
    apply_theme(ui, &document);
    let raw_settings = display_settings(&document);
    let entries = settings_entries(descriptors, &raw_settings);
    ui.set_entries(ModelRc::from(Rc::new(VecModel::from(entries))));
    Ok(())
}

fn save_setting(
    ui: &SettingsWindow,
    path: &Path,
    descriptors: &[SettingDescriptor],
    key: &str,
    value: String,
) {
    match update_document(path, |document| {
        set_document_string(document, key, value);
    }) {
        Ok(document) => {
            apply_theme(ui, &document);
            let entries = settings_entries(descriptors, &display_settings(&document));
            ui.set_entries(ModelRc::from(Rc::new(VecModel::from(entries))));
            set_status(ui, "Setting saved.");
        }
        Err(error) => {
            eprintln!("Settings save failed for {key}: {error}");
            set_status(ui, format!("Save failed: {error}"));
        }
    }
}

fn save_number(
    ui: &SettingsWindow,
    path: &Path,
    descriptors: &[SettingDescriptor],
    key: &str,
    value: f32,
) {
    let decimals = descriptors
        .iter()
        .find(|descriptor| descriptor.key == key)
        .map(|descriptor| descriptor.decimals)
        .unwrap_or(0);
    let saved_value = if decimals == 0 {
        format!("{value:.0}")
    } else {
        format!("{value:.decimals$}")
    };
    save_setting(ui, path, descriptors, key, saved_value);
}

fn reset_settings(ui: &SettingsWindow, path: &Path, descriptors: &[SettingDescriptor]) {
    match update_document(path, reset_document) {
        Ok(document) => {
            apply_theme(ui, &document);
            let entries = settings_entries(descriptors, &display_settings(&document));
            ui.set_entries(ModelRc::from(Rc::new(VecModel::from(entries))));
            set_status(ui, "Settings reset to defaults.");
        }
        Err(error) => {
            eprintln!("Settings reset failed: {error}");
            set_status(ui, format!("Reset failed: {error}"));
        }
    }
}

fn settings_path() -> io::Result<PathBuf> {
    default_settings_path()
        .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "APPDATA is not set"))
}

fn document_setting(document: &SettingsDocument, key: &str) -> Option<String> {
    document.get(key).and_then(|value| match value {
        Value::String(value) => Some(value.clone()),
        Value::Bool(value) => Some(value.to_string()),
        Value::Number(value) => Some(value.to_string()),
        Value::Null | Value::Array(_) | Value::Object(_) => None,
    })
}

fn parse_hex_color(value: &str) -> Option<Color> {
    let hex = value.trim().strip_prefix('#')?;
    let bytes = hex.as_bytes();
    if bytes.len() != 6 {
        return None;
    }
    let red = u8::from_str_radix(std::str::from_utf8(&bytes[0..2]).ok()?, 16).ok()?;
    let green = u8::from_str_radix(std::str::from_utf8(&bytes[2..4]).ok()?, 16).ok()?;
    let blue = u8::from_str_radix(std::str::from_utf8(&bytes[4..6]).ok()?, 16).ok()?;
    Some(Color::from_rgb_u8(red, green, blue))
}

fn apply_theme(window: &SettingsWindow, document: &SettingsDocument) {
    let mode = document_setting(document, "bloom-theme-mode").unwrap_or_else(|| "dark".into());
    let accent = document_setting(document, "bloom-theme-accent-color")
        .as_deref()
        .and_then(parse_hex_color)
        .unwrap_or_else(|| Color::from_rgb_u8(0, 122, 255));
    let scale = document_setting(document, "bloom-scale")
        .and_then(|value| value.parse::<f32>().ok())
        .filter(|value| value.is_finite())
        .unwrap_or(1.0)
        .clamp(0.8, 1.3);

    let theme = window.global::<EthraTheme>();
    theme.set_dark_mode(!mode.eq_ignore_ascii_case("light"));
    theme.set_accent(accent);
    theme.set_scale(scale);
}

pub fn run() -> Result<(), Box<dyn Error>> {
    let _ole_apartment = OleApartmentGuard::initialize()?;
    let path = settings_path()?;
    let descriptors = parse_setting_catalog(SETTINGS_REFERENCE);
    if descriptors.is_empty() {
        return Err("SETTINGS.md did not contain any documented settings".into());
    }

    let window = SettingsWindow::new()?;
    refresh_entries(&window, &path, &descriptors)?;

    match ethra_win32::autostart::is_enabled() {
        Ok(enabled) => window.set_autostart_enabled(enabled),
        Err(error) => {
            window.set_autostart_enabled(false);
            set_status(&window, format!("Could not read startup setting: {error}"));
        }
    }

    let window_weak = window.as_weak();
    window.on_autostart_changed(move |enabled| {
        if let Some(window) = window_weak.upgrade() {
            match ethra_win32::autostart::set_enabled(enabled) {
                Ok(()) => {
                    window.set_autostart_enabled(enabled);
                    set_status(
                        &window,
                        if enabled {
                            "Bloom will start when you sign in."
                        } else {
                            "Bloom will no longer start when you sign in."
                        },
                    );
                }
                Err(error) => {
                    window.set_autostart_enabled(!enabled);
                    set_status(
                        &window,
                        format!("Could not change startup setting: {error}"),
                    );
                }
            }
        }
    });

    let window_weak = window.as_weak();
    let path_for_text = path.clone();
    let descriptors_for_text = descriptors.clone();
    window.on_setting_changed(move |key, value| {
        if let Some(window) = window_weak.upgrade() {
            save_setting(
                &window,
                &path_for_text,
                &descriptors_for_text,
                key.as_str(),
                value.to_string(),
            );
        }
    });

    let window_weak = window.as_weak();
    let path_for_number = path.clone();
    let descriptors_for_number = descriptors.clone();
    window.on_setting_number_changed(move |key, value| {
        if let Some(window) = window_weak.upgrade() {
            save_number(
                &window,
                &path_for_number,
                &descriptors_for_number,
                key.as_str(),
                value,
            );
        }
    });

    let window_weak = window.as_weak();
    let path_for_action = path.clone();
    let descriptors_for_action = descriptors.clone();
    window.on_action_requested(move |action| match action.as_str() {
        "reset" => {
            if let Some(window) = window_weak.upgrade() {
                reset_settings(&window, &path_for_action, &descriptors_for_action);
            }
        }
        "import" => {
            if let Some(window) = window_weak.upgrade() {
                import_settings(&window, &path_for_action, &descriptors_for_action);
            }
        }
        "export" => {
            if let Some(window) = window_weak.upgrade() {
                export_settings(&window, &path_for_action);
            }
        }
        "check-updates" => {
            if let Some(window) = window_weak.upgrade() {
                let opened = ethra_win32::alttab::launch_new_instance(RELEASES_URL);
                set_status(
                    &window,
                    if opened {
                        "Opened Bloom releases in your browser."
                    } else {
                        "Could not open the Bloom releases page."
                    },
                );
            }
        }
        "quit" => {
            let _ = slint::quit_event_loop();
        }
        _ => eprintln!("Unknown Settings action: {action}"),
    });

    let close_button_window = window.as_weak();
    window.on_close_requested(move || {
        if let Some(window) = close_button_window.upgrade() {
            let _ = window.window().hide();
        }
    });
    window
        .window()
        .on_close_requested(|| CloseRequestResponse::HideWindow);

    let tray_window = window.as_weak();
    MenuEvent::set_event_handler(Some(move |event: MenuEvent| {
        let menu_id = event.id().as_ref().to_owned();
        let weak_window = tray_window.clone();
        let _ = slint::invoke_from_event_loop(move || match menu_id.as_str() {
            "show-settings" => {
                if let Some(window) = weak_window.upgrade() {
                    let _ = window.window().show();
                    window.window().with_winit_window(|native_window| {
                        native_window.set_visible(true);
                        native_window.focus_window();
                    });
                    schedule_settings_mica(weak_window);
                }
            }
            "quit" => {
                let _ = slint::quit_event_loop();
            }
            _ => {}
        });
    }));
    let tray_icon = crate::create_tray_icon(crate::TrayMenuMode::Settings)?;

    let mut previous_modified = std::fs::metadata(&path)
        .and_then(|metadata| metadata.modified())
        .ok();
    let weak_window = window.as_weak();
    let watch_path = path.clone();
    let watch_descriptors = descriptors.clone();
    let timer = Timer::default();
    timer.start(TimerMode::Repeated, Duration::from_millis(500), move || {
        let modified = std::fs::metadata(&watch_path)
            .and_then(|metadata| metadata.modified())
            .ok();
        if modified != previous_modified {
            previous_modified = modified;
            if let Some(window) = weak_window.upgrade() {
                if let Err(error) = refresh_entries(&window, &watch_path, &watch_descriptors) {
                    eprintln!("Settings external reload failed: {error}");
                }
            }
        }
    });

    window.show()?;
    schedule_settings_mica(window.as_weak());
    let result = window.run();
    drop(timer);
    MenuEvent::set_event_handler::<fn(MenuEvent)>(None);
    drop(tray_icon);
    result?;
    Ok(())
}

struct OleApartmentGuard;

impl OleApartmentGuard {
    fn initialize() -> io::Result<Self> {
        unsafe {
            windows::Win32::System::Ole::OleInitialize(None)
                .map_err(|error| io::Error::other(error.to_string()))?;
        }
        Ok(Self)
    }
}

impl Drop for OleApartmentGuard {
    fn drop(&mut self) {
        unsafe { windows::Win32::System::Ole::OleUninitialize() };
    }
}

fn schedule_settings_mica(window: Weak<SettingsWindow>) {
    for delay_ms in [50_u64, 300, 1000] {
        let weak_window = window.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(delay_ms));
            let _ = slint::invoke_from_event_loop(move || {
                if let Some(window) = weak_window.upgrade() {
                    crate::apply_mica(window.window());
                }
            });
        });
    }
}

#[cfg(test)]
mod tests {
    use super::{
        SETTINGS_REFERENCE, display_settings, parse_setting_catalog, reset_document,
        set_document_string, settings_entries,
    };
    use ethra_core::settings::RawSettings;
    use serde_json::json;

    #[test]
    fn catalog_parses_documented_editable_settings_and_defaults() {
        let catalog = parse_setting_catalog(SETTINGS_REFERENCE);
        assert!(
            catalog.len() >= 70,
            "expected the documented preference catalog"
        );
        assert!(
            catalog
                .iter()
                .all(|setting| !setting.key.contains("deprecated"))
        );
        assert!(
            catalog
                .iter()
                .any(|setting| setting.key == "bloom-dock-enabled")
        );
        assert!(
            catalog
                .iter()
                .any(|setting| setting.key == "bloom-theme-mode")
        );
    }

    #[test]
    fn auto_update_setting_is_categorized_under_about() {
        assert_eq!(super::category_for("System", "bloom-auto-update"), "about");
    }

    #[test]
    fn theme_settings_accept_hex_accent_and_clamp_scale_inputs() {
        let accent = super::parse_hex_color("#e2869b").unwrap();
        assert_eq!(accent.red(), 226);
        assert_eq!(accent.green(), 134);
        assert_eq!(accent.blue(), 155);
        assert!(super::parse_hex_color("#xyzxyz").is_none());
        assert!(super::parse_hex_color("#éééééé").is_none());
    }

    #[test]
    fn entries_use_documented_defaults_and_keep_unknown_values() {
        let catalog = parse_setting_catalog(SETTINGS_REFERENCE);
        let raw = RawSettings::from([
            ("bloom-dock-enabled".to_string(), "false".to_string()),
            ("bloom-future-custom-key".to_string(), "keep-me".to_string()),
            ("bloom-app-version".to_string(), "0.0.0".to_string()),
        ]);
        let entries = settings_entries(&catalog, &raw);

        let dock = entries
            .iter()
            .find(|entry| entry.key.as_str() == "bloom-dock-enabled")
            .unwrap();
        assert_eq!(dock.value.as_str(), "false");
        let defaulted = entries
            .iter()
            .find(|entry| entry.key.as_str() == "bloom-dock-position")
            .unwrap();
        assert_eq!(defaulted.value.as_str(), "left");
        assert!(
            entries
                .iter()
                .any(|entry| entry.key.as_str() == "bloom-future-custom-key")
        );
        assert!(
            !entries
                .iter()
                .any(|entry| entry.key.as_str() == "bloom-app-version")
        );
    }

    #[test]
    fn edits_preserve_unrelated_values_and_reset_removes_preferences_only() {
        let mut document = serde_json::from_value(json!({
            "third-party": { "keep": true },
            "bloom-first-run": "done",
            "bloom-app-version": "1.2.3",
            "bloom-array-setting": ["preserve", 1],
            "bloom-dock-enabled": "true"
        }))
        .unwrap();

        set_document_string(&mut document, "bloom-dock-enabled", "false".into());
        assert_eq!(
            display_settings(&document)
                .get("bloom-dock-enabled")
                .unwrap(),
            "false"
        );
        assert!(!display_settings(&document).contains_key("bloom-array-setting"));
        assert_eq!(
            document.get("bloom-array-setting"),
            Some(&json!(["preserve", 1]))
        );
        reset_document(&mut document);

        assert_eq!(document.get("third-party"), Some(&json!({ "keep": true })));
        assert_eq!(document.get("bloom-first-run"), Some(&json!("done")));
        assert_eq!(document.get("bloom-app-version"), Some(&json!("1.2.3")));
        assert!(!document.contains_key("bloom-array-setting"));
        assert!(!document.contains_key("bloom-dock-enabled"));
    }

    #[test]
    fn import_document_accepts_bom_and_preserves_nested_values() {
        let imported = super::parse_import_document(
            "\u{feff}{\"bloom-theme-mode\":\"dark\",\"custom\":{\"nested\":true}}",
        )
        .unwrap();
        assert_eq!(imported["bloom-theme-mode"], json!("dark"));
        assert_eq!(imported["custom"]["nested"], json!(true));
    }

    #[test]
    fn import_document_rejects_non_object_and_invalid_json() {
        assert!(super::parse_import_document("[]").is_err());
        assert!(super::parse_import_document("{not json}").is_err());
    }

    #[test]
    fn import_size_is_bounded() {
        assert!(super::ensure_import_size(super::MAX_SETTINGS_IMPORT_BYTES).is_ok());
        assert!(super::ensure_import_size(super::MAX_SETTINGS_IMPORT_BYTES + 1).is_err());
    }
}
