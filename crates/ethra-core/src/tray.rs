use serde::Serialize;

#[derive(Clone, Serialize)]
pub struct TrayApp {
    pub name: String,
    pub path: String,
    pub tray_ids: Vec<String>,
    pub window_handles: Vec<isize>,
}

#[cfg(test)]
mod tests {
    use super::TrayApp;
    use serde_json::json;

    #[test]
    fn empty_tray_app_preserves_all_fields_and_array_shapes() {
        let app = TrayApp {
            name: String::new(),
            path: String::new(),
            tray_ids: Vec::new(),
            window_handles: Vec::new(),
        };

        assert_eq!(
            serde_json::to_value(app).unwrap(),
            json!({
                "name": "",
                "path": "",
                "tray_ids": [],
                "window_handles": []
            })
        );
    }

    #[test]
    fn populated_tray_app_preserves_all_fields_and_handle_numbers() {
        let app = TrayApp {
            name: "Example".into(),
            path: "C:\\Example\\example.exe".into(),
            tray_ids: vec!["icon-a".into(), "icon-b".into()],
            window_handles: vec![12, 345],
        };

        assert_eq!(
            serde_json::to_value(app).unwrap(),
            json!({
                "name": "Example",
                "path": "C:\\Example\\example.exe",
                "tray_ids": ["icon-a", "icon-b"],
                "window_handles": [12, 345]
            })
        );
    }
}
