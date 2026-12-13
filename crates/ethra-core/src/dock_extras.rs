use serde::{Deserialize, Serialize};

#[derive(Clone, Serialize)]
pub struct DockExtra {
    pub id: String,
    pub kind: String,
    pub name: String,
    pub path: String,
    pub icon: Option<String>,
    pub removable: bool,
}

#[derive(Deserialize, Clone, Debug, PartialEq)]
pub struct CustomFolder {
    pub name: String,
    pub path: String,
}

// Win32 GetDriveTypeW values. Kept here so the display-name helper is host-independent.
pub const DRIVE_REMOVABLE: u32 = 2;
pub const DRIVE_FIXED: u32 = 3;
pub const DRIVE_REMOTE: u32 = 4;
pub const DRIVE_CDROM: u32 = 5;
pub const DRIVE_RAMDISK: u32 = 6;

const DRIVE_DEFAULT_NAMES: &[(u32, &str)] = &[
    (DRIVE_REMOVABLE, "Removable Disk"),
    (DRIVE_FIXED, "Local Disk"),
    (DRIVE_REMOTE, "Network Drive"),
    (DRIVE_CDROM, "DVD Drive"),
    (DRIVE_RAMDISK, "RAM Disk"),
];

pub fn parse_custom_folders(raw: &str) -> Vec<CustomFolder> {
    serde_json::from_str::<Vec<CustomFolder>>(raw).unwrap_or_default()
}

pub fn parse_enabled_folders(raw: &str) -> Vec<String> {
    raw.split(',')
        .map(|id| id.trim().to_lowercase())
        .filter(|id| !id.is_empty())
        .collect()
}

pub fn drive_display_name(
    label: Option<&str>,
    remote: Option<&str>,
    drive_type: u32,
    letter: char,
) -> String {
    let base = label
        .filter(|l| !l.is_empty())
        .map(|l| l.to_string())
        .or_else(|| {
            remote
                .and_then(|unc| unc.trim_end_matches('\\').rsplit('\\').next())
                .filter(|share| !share.is_empty())
                .map(|share| share.to_string())
        })
        .or_else(|| {
            DRIVE_DEFAULT_NAMES
                .iter()
                .find(|(t, _)| *t == drive_type)
                .map(|(_, name)| name.to_string())
        })
        .unwrap_or_else(|| "Drive".to_string());
    format!("{} ({}:)", base, letter)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn dock_extra_json_keeps_all_fields_and_null_icon() {
        let extra = DockExtra {
            id: "drive:C".into(),
            kind: "drive".into(),
            name: "Windows (C:)".into(),
            path: "C:\\".into(),
            icon: None,
            removable: false,
        };

        assert_eq!(
            serde_json::to_value(extra).unwrap(),
            json!({
                "id": "drive:C",
                "kind": "drive",
                "name": "Windows (C:)",
                "path": "C:\\",
                "icon": null,
                "removable": false
            })
        );
    }

    #[test]
    fn parses_custom_folders_and_rejects_junk() {
        let folders = parse_custom_folders(r#"[{"name":"Projects","path":"D:\\Projects"}]"#);
        assert_eq!(
            folders,
            vec![CustomFolder {
                name: "Projects".into(),
                path: "D:\\Projects".into()
            }]
        );
        assert!(parse_custom_folders("not json").is_empty());
        assert!(parse_custom_folders("[{\"name\":\"x\"}]").is_empty());
    }

    #[test]
    fn parses_enabled_folders_with_legacy_semantics() {
        assert_eq!(
            parse_enabled_folders("Downloads, documents ,pictures"),
            vec!["downloads", "documents", "pictures"]
        );
        assert_eq!(parse_enabled_folders("none"), vec!["none"]);
        assert!(parse_enabled_folders("").is_empty());
    }

    #[test]
    fn drive_names_keep_label_remote_and_fallback_precedence() {
        assert_eq!(
            drive_display_name(Some("Windows"), None, DRIVE_FIXED, 'C'),
            "Windows (C:)"
        );
        assert_eq!(
            drive_display_name(Some(""), None, DRIVE_REMOVABLE, 'E'),
            "Removable Disk (E:)"
        );
        assert_eq!(
            drive_display_name(None, Some("\\\\server\\projects"), DRIVE_REMOTE, 'Z'),
            "projects (Z:)"
        );
        assert_eq!(
            drive_display_name(
                Some("Games"),
                Some("\\\\server\\projects"),
                DRIVE_REMOTE,
                'Z'
            ),
            "Games (Z:)"
        );
        assert_eq!(
            drive_display_name(None, None, DRIVE_CDROM, 'D'),
            "DVD Drive (D:)"
        );
        assert_eq!(drive_display_name(None, None, 99, 'Q'), "Drive (Q:)");
    }
}
