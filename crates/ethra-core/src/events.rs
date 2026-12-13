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
pub struct SettingsChangedPayload {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SettingsExternalChangedPayload {
    pub key: String,
    pub value: Option<String>,
}

/// Core event surface currently ported from the Tauri event bus.
#[derive(Debug, Clone, PartialEq)]
pub enum ShellEvent {
    MediaUpdate(MediaUpdatePayload),
    WindowsChanged,
    BrightnessChange(BrightnessChangePayload),
    VolumeChange(VolumeChangePayload),
    DockOverlap(bool),
    NotchOverlap(bool),
    SettingsChanged(SettingsChangedPayload),
    SettingsExternalChanged(SettingsExternalChangedPayload),
    WifiChanged,
    BluetoothChanged,
    VisibilityChange(bool),
    DockMaximized(bool),
    BrightnessEdgeHover(bool),
    NotchEdgeHover(bool),
    NotchPointerLeft,
    DockEdgeHover(bool),
    DockPointerLeft,
    NotchClose,
    NotchTriggerClick,
    DockOutsideClick,
    VolumeEdgeHover(bool),
    InstalledAppsUpdated,
    SystemAccentChanged(String),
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
            Self::VisibilityChange(_) => "visibility-change",
            Self::DockMaximized(_) => "dock-maximized",
            Self::BrightnessEdgeHover(_) => "brightness-edge-hover",
            Self::NotchEdgeHover(_) => "notch-edge-hover",
            Self::NotchPointerLeft => "notch-pointer-left",
            Self::DockEdgeHover(_) => "dock-edge-hover",
            Self::DockPointerLeft => "dock-pointer-left",
            Self::NotchClose => "notch-close",
            Self::NotchTriggerClick => "notch-trigger-click",
            Self::DockOutsideClick => "dock-outside-click",
            Self::VolumeEdgeHover(_) => "volume-edge-hover",
            Self::InstalledAppsUpdated => "installed-apps-updated",
            Self::SystemAccentChanged(_) => "system-accent-changed",
        }
    }

    /// Serializes only the event payload, without wrapping it in an enum envelope.
    pub fn payload(&self) -> serde_json::Value {
        let payload = match self {
            Self::MediaUpdate(payload) => serde_json::to_value(payload),
            Self::WindowsChanged
            | Self::WifiChanged
            | Self::BluetoothChanged
            | Self::NotchPointerLeft
            | Self::DockPointerLeft
            | Self::NotchClose
            | Self::NotchTriggerClick
            | Self::DockOutsideClick
            | Self::InstalledAppsUpdated => Ok(serde_json::Value::Null),
            Self::BrightnessChange(payload) => serde_json::to_value(payload),
            Self::VolumeChange(payload) => serde_json::to_value(payload),
            Self::DockOverlap(payload)
            | Self::NotchOverlap(payload)
            | Self::VisibilityChange(payload)
            | Self::DockMaximized(payload)
            | Self::BrightnessEdgeHover(payload)
            | Self::NotchEdgeHover(payload)
            | Self::DockEdgeHover(payload)
            | Self::VolumeEdgeHover(payload) => serde_json::to_value(payload),
            Self::SettingsChanged(payload) => serde_json::to_value(payload),
            Self::SettingsExternalChanged(payload) => serde_json::to_value(payload),
            Self::SystemAccentChanged(payload) => serde_json::to_value(payload),
        };

        payload.expect("ShellEvent payload types are JSON serializable")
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
            (ShellEvent::VisibilityChange(true), "visibility-change"),
            (ShellEvent::DockMaximized(false), "dock-maximized"),
            (
                ShellEvent::BrightnessEdgeHover(true),
                "brightness-edge-hover",
            ),
            (ShellEvent::NotchEdgeHover(false), "notch-edge-hover"),
            (ShellEvent::NotchPointerLeft, "notch-pointer-left"),
            (ShellEvent::DockEdgeHover(true), "dock-edge-hover"),
            (ShellEvent::DockPointerLeft, "dock-pointer-left"),
            (ShellEvent::NotchClose, "notch-close"),
            (ShellEvent::NotchTriggerClick, "notch-trigger-click"),
            (ShellEvent::DockOutsideClick, "dock-outside-click"),
            (ShellEvent::VolumeEdgeHover(false), "volume-edge-hover"),
            (ShellEvent::InstalledAppsUpdated, "installed-apps-updated"),
            (
                ShellEvent::SystemAccentChanged("#aabbcc".into()),
                "system-accent-changed",
            ),
        ];

        for (event, expected_name) in events {
            assert_eq!(event.event_name(), expected_name);
        }
    }

    #[test]
    fn interaction_event_payloads_keep_bool_unit_and_string_shapes() {
        let cases = [
            (
                ShellEvent::VisibilityChange(true),
                "visibility-change",
                serde_json::json!(true),
            ),
            (
                ShellEvent::DockMaximized(false),
                "dock-maximized",
                serde_json::json!(false),
            ),
            (
                ShellEvent::BrightnessEdgeHover(true),
                "brightness-edge-hover",
                serde_json::json!(true),
            ),
            (
                ShellEvent::NotchEdgeHover(false),
                "notch-edge-hover",
                serde_json::json!(false),
            ),
            (
                ShellEvent::NotchPointerLeft,
                "notch-pointer-left",
                serde_json::Value::Null,
            ),
            (
                ShellEvent::DockEdgeHover(true),
                "dock-edge-hover",
                serde_json::json!(true),
            ),
            (
                ShellEvent::DockPointerLeft,
                "dock-pointer-left",
                serde_json::Value::Null,
            ),
            (
                ShellEvent::NotchClose,
                "notch-close",
                serde_json::Value::Null,
            ),
            (
                ShellEvent::NotchTriggerClick,
                "notch-trigger-click",
                serde_json::Value::Null,
            ),
            (
                ShellEvent::DockOutsideClick,
                "dock-outside-click",
                serde_json::Value::Null,
            ),
            (
                ShellEvent::VolumeEdgeHover(false),
                "volume-edge-hover",
                serde_json::json!(false),
            ),
            (
                ShellEvent::InstalledAppsUpdated,
                "installed-apps-updated",
                serde_json::Value::Null,
            ),
            (
                ShellEvent::SystemAccentChanged("#aabbcc".into()),
                "system-accent-changed",
                serde_json::json!("#aabbcc"),
            ),
        ];

        for (event, expected_name, expected_payload) in cases {
            assert_eq!(event.event_name(), expected_name);
            assert_eq!(event.payload(), expected_payload);
        }
    }

    #[test]
    fn event_payloads_serialize_as_typed_fields() {
        let event = ShellEvent::SettingsExternalChanged(SettingsExternalChangedPayload {
            key: "bloom-theme-mode".into(),
            value: None,
        });
        assert_eq!(event.event_name(), "settings-external-changed");
        assert_eq!(
            event.payload(),
            serde_json::json!({"key": "bloom-theme-mode", "value": null})
        );
    }

    #[test]
    fn core_event_payloads_match_existing_tauri_shapes() {
        let brightness = ShellEvent::BrightnessChange(BrightnessChangePayload { brightness: 70 });
        assert_eq!(brightness.event_name(), "brightness-change");
        assert_eq!(brightness.payload(), serde_json::json!({"brightness": 70}));

        let volume = ShellEvent::VolumeChange(VolumeChangePayload {
            volume: 0.5,
            is_muted: false,
        });
        assert_eq!(volume.event_name(), "volume-change");
        assert_eq!(
            volume.payload(),
            serde_json::json!({"volume": 0.5, "is_muted": false})
        );

        let setting = ShellEvent::SettingsChanged(SettingsChangedPayload {
            key: "bloom-theme-mode".into(),
            value: "dark".into(),
        });
        assert_eq!(setting.event_name(), "settings-changed");
        assert_eq!(
            setting.payload(),
            serde_json::json!({"key": "bloom-theme-mode", "value": "dark"})
        );

        let media = ShellEvent::MediaUpdate(MediaUpdatePayload {
            title: "Track".into(),
            artist: "Artist".into(),
            is_playing: true,
            has_media: true,
            artwork: None,
            position_ms: 10,
            duration_ms: 100,
            seek_enabled: true,
            position_updated_at: 20,
            source_id: None,
            source_name: None,
            available_sources: Vec::new(),
        });
        assert_eq!(media.event_name(), "media-update");
        assert_eq!(media.payload()["title"], "Track");
        assert_eq!(media.payload()["artist"], "Artist");
        assert_eq!(media.payload()["available_sources"], serde_json::json!([]));

        for event in [
            ShellEvent::WindowsChanged,
            ShellEvent::WifiChanged,
            ShellEvent::BluetoothChanged,
        ] {
            assert_eq!(event.payload(), serde_json::Value::Null);
        }
    }
}
