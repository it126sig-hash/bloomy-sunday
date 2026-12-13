use serde::{Deserialize, Serialize};

pub use ethra_core::audio::AudioSessionInfo;
pub use ethra_core::types::{
    AppInfo, MediaSessionItem, ScreenRect as IntRect, VirtualDesktopInfo, WifiStatus,
};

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
