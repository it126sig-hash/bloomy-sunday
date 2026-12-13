use serde::{Deserialize, Serialize};

/// Raw RGBA image data ready to upload to a UI texture without Base64 encoding.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RgbaImageData {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

/// An item available to the media session selector.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct MediaSessionItem {
    pub id: String,
    pub app_id: String,
    pub app_name: String,
    pub title: String,
    pub artist: String,
    pub is_playing: bool,
    pub is_selected: bool,
}

/// Logical/physical rectangle in screen coordinates.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct ScreenRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[cfg(test)]
mod tests {
    use super::MediaSessionItem;

    #[test]
    fn media_session_item_serializes_with_the_existing_field_shape() {
        let item = MediaSessionItem {
            id: "session-1".into(),
            app_id: "app.example".into(),
            app_name: "Example Player".into(),
            title: "Song".into(),
            artist: "Artist".into(),
            is_playing: true,
            is_selected: false,
        };

        assert_eq!(
            serde_json::to_value(item).unwrap(),
            serde_json::json!({
                "id": "session-1",
                "app_id": "app.example",
                "app_name": "Example Player",
                "title": "Song",
                "artist": "Artist",
                "is_playing": true,
                "is_selected": false
            })
        );
    }
}
