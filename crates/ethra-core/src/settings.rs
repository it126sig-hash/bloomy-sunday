use serde_json::Value;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

#[derive(Debug, Clone, PartialEq)]
pub struct EthraSettings {
    pub dark_mode: bool,
    pub scale: f32,
    pub overlay_display: String,
    pub alttab_enabled: bool,
    pub alttab_confirm_on_release: bool,
    pub alttab_edge_trigger: bool,
    pub alttab_position: String,
    pub alttab_shadow_enabled: bool,
    pub alttab_shadow_intensity: f32,
    pub alttab_shadow_spread: i32,
    pub volume_overlay_enabled: bool,
    pub brightness_overlay_enabled: bool,
    pub overlay_shadow_enabled: bool,
    pub overlay_shadow_intensity: f32,
    pub overlay_shadow_spread: i32,
    pub corners_enabled: bool,
    pub corner_size: i32,
}

impl Default for EthraSettings {
    fn default() -> Self {
        Self {
            dark_mode: true,
            scale: 1.0,
            overlay_display: "primary".to_string(),
            alttab_enabled: true,
            alttab_confirm_on_release: true,
            alttab_edge_trigger: false,
            alttab_position: "right".to_string(),
            alttab_shadow_enabled: true,
            alttab_shadow_intensity: 0.5,
            alttab_shadow_spread: 0,
            volume_overlay_enabled: true,
            brightness_overlay_enabled: true,
            overlay_shadow_enabled: true,
            overlay_shadow_intensity: 0.5,
            overlay_shadow_spread: 0,
            corners_enabled: true,
            corner_size: 26,
        }
    }
}

fn parse_bool(map: &HashMap<String, String>, key: &str, default: bool) -> bool {
    match map.get(key).map(|s| s.trim().to_ascii_lowercase()) {
        Some(ref v) if v == "true" => true,
        Some(ref v) if v == "false" => false,
        _ => default,
    }
}

fn parse_f32(map: &HashMap<String, String>, key: &str, default: f32) -> f32 {
    map.get(key)
        .and_then(|s| s.trim().parse::<f32>().ok())
        .filter(|v| v.is_finite())
        .unwrap_or(default)
}

fn parse_i32(map: &HashMap<String, String>, key: &str, default: i32) -> i32 {
    map.get(key)
        .and_then(|s| s.trim().parse::<i32>().ok())
        .unwrap_or(default)
}

impl EthraSettings {
    pub fn from_map(map: &HashMap<String, String>) -> Self {
        let mut s = Self::default();
        if let Some(theme) = map.get("bloom-theme") {
            s.dark_mode = !theme.eq_ignore_ascii_case("light");
        }
        s.scale = parse_f32(map, "bloom-scale", s.scale).clamp(0.5, 2.5);
        if let Some(disp) = map.get("bloom-overlay-display") {
            if !disp.trim().is_empty() {
                s.overlay_display = disp.trim().to_string();
            }
        }
        s.alttab_enabled = parse_bool(map, "bloom-alttab-enabled", s.alttab_enabled);
        s.alttab_confirm_on_release = parse_bool(
            map,
            "bloom-alttab-confirm-on-release",
            s.alttab_confirm_on_release,
        );
        s.alttab_edge_trigger = parse_bool(map, "bloom-alttab-edge-trigger", s.alttab_edge_trigger);
        if let Some(pos) = map.get("bloom-alttab-position") {
            s.alttab_position = if pos.trim().eq_ignore_ascii_case("left") {
                "left".to_string()
            } else {
                "right".to_string()
            };
        }
        s.alttab_shadow_enabled =
            parse_bool(map, "bloom-alttab-shadow-enabled", s.alttab_shadow_enabled);
        s.alttab_shadow_intensity =
            parse_f32(map, "bloom-alttab-shadow-intensity", s.alttab_shadow_intensity);
        s.alttab_shadow_spread =
            parse_i32(map, "bloom-alttab-shadow-spread", s.alttab_shadow_spread);
        s.volume_overlay_enabled = parse_bool(
            map,
            "bloom-volume-overlay-enabled",
            s.volume_overlay_enabled,
        );
        s.brightness_overlay_enabled = parse_bool(
            map,
            "bloom-brightness-overlay-enabled",
            s.brightness_overlay_enabled,
        );
        s.overlay_shadow_enabled = parse_bool(
            map,
            "bloom-overlay-shadow-enabled",
            s.overlay_shadow_enabled,
        );
        s.overlay_shadow_intensity = parse_f32(
            map,
            "bloom-overlay-shadow-intensity",
            s.overlay_shadow_intensity,
        );
        s.overlay_shadow_spread =
            parse_i32(map, "bloom-overlay-shadow-spread", s.overlay_shadow_spread);
        s.corners_enabled = parse_bool(map, "bloom-corners-enabled", s.corners_enabled);
        s.corner_size = parse_i32(map, "bloom-corner-size", s.corner_size).clamp(0, 80);
        s
    }

    pub fn from_json_str(json: &str) -> Self {
        let Ok(Value::Object(obj)) = serde_json::from_str::<Value>(json) else {
            return Self::default();
        };
        let mut map = HashMap::with_capacity(obj.len());
        for (k, v) in obj {
            let val_str = match v {
                Value::String(s) => s,
                Value::Bool(b) => b.to_string(),
                Value::Number(n) => n.to_string(),
                _ => continue,
            };
            map.insert(k, val_str);
        }
        Self::from_map(&map)
    }
}

/// Default settings path shared with Tauri during hybrid mode (`%APPDATA%/bloom/settings.json`).
pub fn default_settings_path() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(|dir| PathBuf::from(dir).join("bloom").join("settings.json"))
}

pub fn load_settings(path: &Path) -> EthraSettings {
    match std::fs::read_to_string(path) {
        Ok(content) => EthraSettings::from_json_str(&content),
        Err(_) => EthraSettings::default(),
    }
}

/// Poll `settings.json` mtime in a background thread and emit updates when changed.
pub fn watch_settings_file(path: PathBuf, on_change: Arc<dyn Fn(EthraSettings) + Send + Sync>) {
    std::thread::Builder::new()
        .name("ethra-settings-watcher".to_string())
        .spawn(move || {
            let mut last_mtime: Option<SystemTime> =
                std::fs::metadata(&path).and_then(|m| m.modified()).ok();
            loop {
                std::thread::sleep(Duration::from_millis(500));
                let mtime = std::fs::metadata(&path).and_then(|m| m.modified()).ok();
                if mtime != last_mtime && mtime.is_some() {
                    last_mtime = mtime;
                    let settings = load_settings(&path);
                    on_change(settings);
                }
            }
        })
        .ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_bloom_settings_json() {
        let raw = r#"{
            "bloom-theme": "light",
            "bloom-scale": "1.25",
            "bloom-alttab-position": "left",
            "bloom-alttab-edge-trigger": "true",
            "bloom-alttab-confirm-on-release": "false",
            "bloom-corner-size": "32"
        }"#;
        let s = EthraSettings::from_json_str(raw);
        assert!(!s.dark_mode);
        assert!((s.scale - 1.25).abs() < f32::EPSILON);
        assert_eq!(s.alttab_position, "left");
        assert!(s.alttab_edge_trigger);
        assert!(!s.alttab_confirm_on_release);
        assert_eq!(s.corner_size, 32);
    }
}
