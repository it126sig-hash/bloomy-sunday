use serde::{Deserialize, Serialize};

#[derive(Deserialize, Debug)]
#[serde(rename = "WmiMonitorBrightness")]
#[serde(rename_all = "PascalCase")]
pub struct WmiMonitorBrightness {
    pub current_brightness: u8,
}

/// Raised by Windows whenever a display's brightness changes, by any means.
#[derive(Deserialize, Debug)]
#[serde(rename = "WmiMonitorBrightnessEvent")]
#[serde(rename_all = "PascalCase")]
pub struct WmiMonitorBrightnessEvent {
    pub brightness: u8,
}

#[derive(Clone, Serialize)]
pub struct AudioVisualizationData {
    pub frequencies: Vec<f32>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct MediaSessionItem {
    pub id: String,
    pub app_id: String,
    pub app_name: String,
    pub title: String,
    pub artist: String,
    pub is_playing: bool,
    pub is_selected: bool,
}

#[derive(Serialize, Clone)]
pub struct MediaInfo {
    pub title: String,
    pub artist: String,
    pub is_playing: bool,
    pub has_media: bool,
    pub artwork: Option<Vec<String>>,
    #[serde(default)]
    pub position_ms: i64,
    #[serde(default)]
    pub duration_ms: i64,
    #[serde(default)]
    pub seek_enabled: bool,
    #[serde(default)]
    pub position_updated_at: u64,
    #[serde(default)]
    pub source_id: Option<String>,
    #[serde(default)]
    pub source_name: Option<String>,
    #[serde(default)]
    pub available_sources: Vec<MediaSessionItem>,
}

pub enum SystemCommand {
    SetVolume(f32),
    MediaPlayPause,
    MediaNext,
    MediaPrevious,
    MediaSeek(i64),
    ToggleVisibility(bool),
}

#[derive(Clone, Copy, Deserialize, Debug)]
pub struct IntRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct AppInfo {
    pub name: String,
    pub path: String,
    pub icon: Option<String>,
    pub is_running: bool,
    pub hwnd: Option<isize>,
    pub executable: Option<String>,
    pub all_hwnds: Option<Vec<(isize, String)>>, // (hwnd, title)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub profile_icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub profile_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub profile_id: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct AltTabWindowInfo {
    pub hwnd: isize,
    pub title: String,
    pub app_name: String,
    pub path: String,
    pub count: usize,
    pub icon: Option<String>,
    pub profile_icon: Option<String>,
    pub profile_name: Option<String>,
}

#[derive(Clone, Serialize)]
pub struct BrightnessChangeEvent {
    pub brightness: u32,
}

#[derive(Clone, Serialize)]
pub struct VolumeChangeEvent {
    pub volume: f32,
    pub is_muted: bool,
}

#[derive(Clone, Serialize)]
pub struct WifiStatus {
    pub enabled: bool,
    pub connected: bool,
    /// The connected network's name, for the controls tile.
    pub ssid: Option<String>,
    pub ip: Option<String>,
    pub vpn: Option<String>,
}

#[derive(Clone, Serialize)]
pub struct AudioSessionInfo {
    pub pid: u32,
    pub name: String,
    pub process_path: Option<String>,
    pub volume: f32,
    pub is_muted: bool,
}

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct VirtualDesktopInfo {
    pub id: usize,
    pub name: String,
    pub is_active: bool,
    pub wallpaper: Option<String>,
}
