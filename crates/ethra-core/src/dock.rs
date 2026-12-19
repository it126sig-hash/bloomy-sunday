//! Pure Dock identity and matching rules shared by native hosts.
//! Mirrors the pinned/running matching in the legacy React Dock.

use crate::types::AppInfo;

const HOST_PROCESSES: [&str; 6] = [
    "msedge.exe",
    "chrome.exe",
    "brave.exe",
    "applicationframehost.exe",
    "chrome_proxy.exe",
    "msedge_proxy.exe",
];

pub fn is_browser_host(path: &str) -> bool {
    let path = path.to_lowercase();
    HOST_PROCESSES.iter().any(|host| path.contains(host))
}

/// A stable identity for a Dock item, including the window name and profile for
/// browser-hosted apps whose windows share one executable.
pub fn app_identity(
    path: &str,
    executable: Option<&str>,
    name: Option<&str>,
    profile_id: Option<&str>,
) -> String {
    if path.is_empty() {
        return String::new();
    }
    let normalized = path.to_lowercase().replace('\\', "/");
    if !normalized.contains('/') {
        return normalized;
    }
    if let Some(name) = name.filter(|value| !value.is_empty() && is_browser_host(&normalized)) {
        let identity = format!("{normalized}:{}", name.to_lowercase());
        return match profile_id {
            Some(profile) if !profile.is_empty() => {
                format!("{identity}:{}", profile.to_lowercase())
            }
            _ => identity,
        };
    }
    if let Some(executable) = executable.filter(|s| !s.is_empty()) {
        return format!("{normalized}:{}", executable.to_lowercase());
    }
    normalized
}

pub fn item_key(app: &AppInfo) -> String {
    app_identity(
        &app.path,
        app.executable.as_deref(),
        Some(&app.name),
        app.profile_id
            .as_deref()
            .filter(|value| !value.is_empty())
            .or(app.profile_name.as_deref()),
    )
}

fn file_of(path: &str) -> String {
    let file = path
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or_default()
        .to_lowercase();
    file.strip_suffix(".lnk").unwrap_or(&file).to_owned()
}

fn is_identifier(path: &str) -> bool {
    !path.contains(['/', '\\'])
}

fn normalized_executable(executable: &str) -> String {
    if executable.ends_with(".exe") {
        executable.to_owned()
    } else {
        format!("{executable}.exe")
    }
}

/// Fuzzy equality for a pinned entry and a running or installed app.
/// Browser hosts deliberately require the full identity to avoid merging PWAs.
pub fn is_same_app(a: &AppInfo, b: &AppInfo) -> bool {
    if a.path.is_empty() || b.path.is_empty() {
        return false;
    }
    if item_key(a) == item_key(b) {
        return true;
    }
    if is_browser_host(&a.path) || is_browser_host(&b.path) {
        return false;
    }

    let a_id = is_identifier(&a.path);
    let b_id = is_identifier(&b.path);
    if a_id && b_id {
        return false;
    }
    if a_id != b_id {
        let file_side = if a_id { b } else { a };
        let id_lower = if a_id { &a.path } else { &b.path }.to_lowercase();
        let a_name = a.name.to_lowercase();
        let b_name = b.name.to_lowercase();
        if a_name != b_name && !a_name.contains(&b_name) && !b_name.contains(&a_name) {
            return false;
        }
        let executable = file_side
            .executable
            .as_deref()
            .filter(|name| !name.is_empty())
            .map(str::to_lowercase)
            .unwrap_or_else(|| file_of(&file_side.path));
        let stem = executable
            .strip_suffix(".exe")
            .or_else(|| executable.strip_suffix(".lnk"))
            .unwrap_or(&executable);
        if stem.len() >= 3 && id_lower.contains(stem) {
            return true;
        }
        if ["chrome.", "msedge.", "brave."]
            .iter()
            .any(|prefix| id_lower.starts_with(prefix))
            && HOST_PROCESSES.iter().any(|host| {
                executable.contains(host.strip_suffix(".exe").unwrap_or(host))
                    || file_side
                        .path
                        .to_lowercase()
                        .contains(host.strip_suffix(".exe").unwrap_or(host))
            })
        {
            return true;
        }
        return false;
    }

    if app_identity(&a.path, None, None, None) == app_identity(&b.path, None, None, None) {
        return true;
    }
    let a_exe = a
        .executable
        .as_deref()
        .filter(|name| !name.is_empty())
        .map(str::to_lowercase)
        .unwrap_or_else(|| file_of(&a.path));
    let b_exe = b
        .executable
        .as_deref()
        .filter(|name| !name.is_empty())
        .map(str::to_lowercase)
        .unwrap_or_else(|| file_of(&b.path));
    !a_exe.is_empty()
        && !b_exe.is_empty()
        && normalized_executable(&a_exe) == normalized_executable(&b_exe)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(name: &str, path: &str, executable: Option<&str>) -> AppInfo {
        AppInfo {
            name: name.into(),
            path: path.into(),
            executable: executable.map(str::to_owned),
            ..AppInfo::default()
        }
    }

    #[test]
    fn browser_pwa_identity_keeps_title_and_profile_separate() {
        let mut a = app("Mail", r"C:\Browser\msedge.exe", Some("msedge.exe"));
        let mut b = a.clone();
        b.name = "Calendar".into();
        assert_ne!(item_key(&a), item_key(&b));
        assert!(!is_same_app(&a, &b));

        b.name = a.name.clone();
        a.profile_id = Some("Profile 1".into());
        b.profile_id = Some("Profile 2".into());
        assert_ne!(item_key(&a), item_key(&b));
        assert!(!is_same_app(&a, &b));

        a.profile_id = Some(String::new());
        a.profile_name = Some("Profile 1".into());
        assert!(item_key(&a).ends_with(":profile 1"));
    }

    #[test]
    fn aumid_and_executable_match_only_when_name_and_stem_agree() {
        let id = app("Zed", "ZedIndustries.Zed", None);
        let exe = app("Zed", r"C:\Apps\Zed.exe", Some("Zed.exe"));
        assert!(is_same_app(&id, &exe));
        assert!(!is_same_app(
            &id,
            &app("Other", r"C:\Apps\Zed.exe", Some("Zed.exe"))
        ));
        assert!(!is_same_app(&id, &app("Zed", "OtherIndustries.App", None)));
    }

    #[test]
    fn shortcut_and_exe_match_without_duplicate_pin() {
        let shortcut = app("Editor", r"C:\Start\editor.lnk", Some("editor.exe"));
        let running = app("Editor", r"C:\Apps\editor.exe", Some("editor.exe"));
        assert!(is_same_app(&shortcut, &running));
        assert!(is_same_app(&running, &shortcut));
        assert!(!is_same_app(
            &shortcut,
            &app("Other", r"C:\Apps\other.exe", None)
        ));
    }

    #[test]
    fn shell_ids_and_empty_paths_do_not_match_fuzzily() {
        assert!(!is_same_app(
            &app("One", "Vendor.One", None),
            &app("One", "Vendor.Two", None)
        ));
        assert!(!is_same_app(&app("", "", None), &app("", "", None)));
        assert_eq!(app_identity("", None, None, None), "");
    }
}
