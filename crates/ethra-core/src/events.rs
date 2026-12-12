use serde::Serialize;

/// Typed snapshot emitted when the active media session changes.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct MediaUpdatePayload {
    pub title: String,
    pub artist: String,
    pub is_playing: bool,
    pub has_media: bool,
    pub artwork: Option<Vec<String>>,
    pub position_ms: i64,
    pub duration_ms: i64,
    pub seek_enabled: bool,
    pub position_updated_at: u64,
    pub source_id: Option<String>,
    pub source_name: Option<String>,
    pub available_sources: Vec<MediaSessionItem>,
}

/// An item available to the media session selector.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MediaSessionItem {
    pub id: String,
    pub app_id: String,
    pub app_name: String,
    pub title: String,
    pub artist: String,
    pub is_playing: bool,
    pub is_selected: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct BrightnessChangePayload {
    pub brightness: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct VolumeChangePayload {
    pub volume: f32,
    pub is_muted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SettingChangePayload {
    pub key: String,
    pub value: Option<String>,
}

/// Core event surface currently ported from the Tauri event bus.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub enum ShellEvent {
    MediaUpdate(MediaUpdatePayload),
    WindowsChanged,
    BrightnessChange(BrightnessChangePayload),
    VolumeChange(VolumeChangePayload),
    DockOverlap(bool),
    NotchOverlap(bool),
    SettingsChanged(SettingChangePayload),
    SettingsExternalChanged(SettingChangePayload),
    WifiChanged,
    BluetoothChanged,
}

impl ShellEvent {
    /// Stable event names retained for compatibility with existing listeners.
    pub const fn event_name(&self) -> &'static str {
        match self {
            Self::MediaUpdate(_) => "media-update",
            Self::WindowsChanged => "windows-changed",
            Self::BrightnessChange(_) => "brightness-change",
            Self::VolumeChange(_) => "volume-change",
            Self::DockOverlap(_) => "dock-overlap",
            Self::NotchOverlap(_) => "notch-overlap",
            Self::SettingsChanged(_) => "settings-changed",
            Self::SettingsExternalChanged(_) => "settings-external-changed",
            Self::WifiChanged => "wifi-changed",
            Self::BluetoothChanged => "bluetooth-changed",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EventSinkError {
    pub message: String,
}

impl EventSinkError {
    pub fn new(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
        }
    }
}

/// Adapter boundary for publishing core events into a host UI/event loop.
pub trait EventSink: Send + Sync {
    fn emit(&self, event: ShellEvent) -> Result<(), EventSinkError>;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn event_names_match_existing_shell_contract() {
        let events = [
            (ShellEvent::WindowsChanged, "windows-changed"),
            (ShellEvent::DockOverlap(false), "dock-overlap"),
            (ShellEvent::NotchOverlap(true), "notch-overlap"),
            (ShellEvent::WifiChanged, "wifi-changed"),
            (ShellEvent::BluetoothChanged, "bluetooth-changed"),
        ];

        for (event, expected_name) in events {
            assert_eq!(event.event_name(), expected_name);
        }
    }

    #[test]
    fn event_payloads_serialize_as_typed_fields() {
        let event = ShellEvent::SettingsExternalChanged(SettingChangePayload {
            key: "bloom-theme-mode".into(),
            value: None,
        });
        let serialized = serde_json::to_value(event).unwrap();
        assert_eq!(
            serialized["SettingsExternalChanged"]["key"],
            "bloom-theme-mode"
        );
        assert!(serialized["SettingsExternalChanged"]["value"].is_null());
    }
}
