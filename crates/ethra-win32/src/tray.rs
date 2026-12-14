use ethra_core::tray::TrayApp;
use std::collections::HashMap;
use windows::core::{BOOL, GUID, PCWSTR, PWSTR};
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM};
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::System::Registry::*;
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Shell::{
    SHGetKnownFolderPath, Shell_NotifyIconGetRect, KF_FLAG_DEFAULT, NOTIFYICONIDENTIFIER,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, FindWindowExW, GetWindowThreadProcessId, HWND_MESSAGE,
};

struct Key(HKEY);

impl Drop for Key {
    fn drop(&mut self) {
        unsafe {
            let _ = RegCloseKey(self.0);
        }
    }
}

unsafe fn open_key(parent: HKEY, name: &str) -> Option<Key> {
    let name: Vec<u16> = name.encode_utf16().chain(Some(0)).collect();
    let mut key = HKEY::default();
    RegOpenKeyExW(parent, PCWSTR(name.as_ptr()), Some(0), KEY_READ, &mut key)
        .ok()
        .ok()?;
    Some(Key(key))
}

unsafe fn value(key: HKEY, name: &str, expected: REG_VALUE_TYPE) -> Option<Vec<u8>> {
    let name: Vec<u16> = name.encode_utf16().chain(Some(0)).collect();
    let mut kind = REG_VALUE_TYPE::default();
    let mut size = 0;
    RegQueryValueExW(
        key,
        PCWSTR(name.as_ptr()),
        None,
        Some(&mut kind),
        None,
        Some(&mut size),
    )
    .ok()
    .ok()?;
    if kind != expected || size > 65_536 {
        return None;
    }
    let mut bytes = vec![0; size as usize];
    RegQueryValueExW(
        key,
        PCWSTR(name.as_ptr()),
        None,
        Some(&mut kind),
        Some(bytes.as_mut_ptr()),
        Some(&mut size),
    )
    .ok()
    .ok()?;
    if kind != expected {
        return None;
    }
    bytes.truncate(size as usize);
    Some(bytes)
}

unsafe fn string(key: HKEY, name: &str) -> Option<String> {
    let bytes = value(key, name, REG_SZ)?;
    let chars: Vec<u16> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|byte| u16::from_le_bytes([byte[0], byte[1]]))
        .take_while(|ch| *ch != 0)
        .collect();
    String::from_utf16(&chars).ok()
}

fn parse_guid(text: &str) -> Option<GUID> {
    GUID::try_from(text.trim_start_matches('{').trim_end_matches('}')).ok()
}

unsafe fn resolve_path(path: &str) -> Option<String> {
    if !path.starts_with('{') {
        return Some(path.to_owned());
    }
    let end = path.find('}')?;
    let id = parse_guid(&path[..=end])?;
    let folder = SHGetKnownFolderPath(&id, KF_FLAG_DEFAULT, None).ok()?;
    let base = folder.to_string().ok();
    CoTaskMemFree(Some(folder.0 as _));
    Some(format!("{}{}", base?, &path[end + 1..]))
}

struct IconCandidate {
    key: String,
    path: String,
}

unsafe extern "system" fn collect_window(hwnd: HWND, param: LPARAM) -> BOOL {
    let windows = &mut *(param.0 as *mut Vec<(isize, String)>);
    let mut pid = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));
    if let Some(path) = process_image_path(pid) {
        windows.push((hwnd.0 as isize, path));
    }
    BOOL(1)
}

unsafe fn process_windows() -> Vec<(isize, String)> {
    let mut windows = Vec::new();
    let param = LPARAM(&mut windows as *mut Vec<(isize, String)> as isize);
    let _ = EnumWindows(Some(collect_window), param);
    // Some apps own their notification icon through a message-only window.
    let mut previous = None;
    while let Ok(hwnd) = FindWindowExW(Some(HWND_MESSAGE), previous, PCWSTR::null(), PCWSTR::null())
    {
        let _ = collect_window(hwnd, param);
        previous = Some(hwnd);
    }
    windows
}

fn process_image_path(pid: u32) -> Option<String> {
    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) }.ok()?;
    let mut buffer = [0u16; 1024];
    let mut size = buffer.len() as u32;
    let result = unsafe {
        QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buffer.as_mut_ptr()),
            &mut size,
        )
    };
    let _ = unsafe { CloseHandle(handle) };
    result.ok()?;
    Some(String::from_utf16_lossy(&buffer[..size as usize]))
}

fn live_icons(windows: &[(isize, String)], include_own: bool) -> Vec<IconCandidate> {
    unsafe {
        let Some(root) = open_key(HKEY_CURRENT_USER, "Control Panel\\NotifyIconSettings") else {
            return Vec::new();
        };
        let own_path = std::env::current_exe()
            .ok()
            .map(|path| path.to_string_lossy().to_lowercase());
        let mut result = Vec::new();
        for index in 0..4096 {
            let mut name = [0u16; 256];
            let mut length = name.len() as u32;
            if RegEnumKeyExW(
                root.0,
                index,
                Some(PWSTR(name.as_mut_ptr())),
                &mut length,
                None,
                None,
                None,
                None,
            )
            .is_err()
            {
                break;
            }
            let key_name = String::from_utf16_lossy(&name[..length as usize]);
            let Some(key) = open_key(root.0, &key_name) else {
                continue;
            };
            let Some(path) = string(key.0, "ExecutablePath").and_then(|path| resolve_path(&path))
            else {
                continue;
            };
            if !include_own && own_path.as_deref() == Some(&path.to_lowercase()) {
                continue;
            }

            let mut identifier = NOTIFYICONIDENTIFIER {
                cbSize: std::mem::size_of::<NOTIFYICONIDENTIFIER>() as u32,
                ..Default::default()
            };
            if let Some(guid) = string(key.0, "IconGuid").and_then(|value| parse_guid(&value)) {
                identifier.guidItem = guid;
                if !windows
                    .iter()
                    .any(|(_, executable)| executable.eq_ignore_ascii_case(&path))
                    || Shell_NotifyIconGetRect(&identifier).is_err()
                {
                    continue;
                }
            } else if let Some(uid) = value(key.0, "UID", REG_DWORD)
                .and_then(|value| <[u8; 4]>::try_from(value).ok())
                .map(u32::from_le_bytes)
            {
                identifier.uID = uid;
                let owner = windows.iter().find(|(hwnd, executable)| {
                    if !executable.eq_ignore_ascii_case(&path) {
                        return false;
                    }
                    identifier.hWnd = HWND(*hwnd as _);
                    Shell_NotifyIconGetRect(&identifier).is_ok()
                });
                if owner.is_none() {
                    continue;
                }
            } else {
                continue;
            }
            result.push(IconCandidate {
                key: key_name,
                path,
            });
        }
        result
    }
}

fn is_explorer_hosted_icon(path: &str) -> bool {
    std::path::Path::new(path)
        .file_name()
        .is_some_and(|name| name.to_string_lossy().eq_ignore_ascii_case("explorer.exe"))
}

fn group_icons(
    windows: &[(isize, String)],
    icons: Vec<IconCandidate>,
    mut name_resolver: impl FnMut(&str) -> String,
) -> Vec<TrayApp> {
    let mut apps: HashMap<String, TrayApp> = HashMap::new();
    for icon in icons
        .into_iter()
        .filter(|icon| !is_explorer_hosted_icon(&icon.path))
    {
        let key = icon.path.to_lowercase();
        let app = apps.entry(key).or_insert_with(|| TrayApp {
            name: name_resolver(&icon.path),
            window_handles: windows
                .iter()
                .filter(|(_, path)| path.eq_ignore_ascii_case(&icon.path))
                .map(|(handle, _)| *handle)
                .collect(),
            path: icon.path,
            tray_ids: Vec::new(),
        });
        app.tray_ids.push(icon.key);
    }
    let mut apps: Vec<_> = apps.into_values().collect();
    apps.sort_by(|a, b| a.path.cmp(&b.path));
    apps
}

/// Discover live notification icons and group them by executable path.
/// The host provides display-name policy so this crate remains independent of Tauri.
pub fn enumerate_with_name_resolver(name_resolver: impl FnMut(&str) -> String) -> Vec<TrayApp> {
    unsafe {
        let windows = process_windows();
        let icons = live_icons(&windows, false);
        group_icons(&windows, icons, name_resolver)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grouping_is_case_insensitive_sorted_and_resolves_name_once_per_app() {
        let windows = vec![
            (20, "C:\\Apps\\z.exe".into()),
            (10, "c:\\apps\\A.exe".into()),
            (11, "C:\\Apps\\a.EXE".into()),
            (50, "C:\\Windows\\explorer.exe".into()),
        ];
        let icons = vec![
            IconCandidate {
                key: "z-id".into(),
                path: "C:\\Apps\\z.exe".into(),
            },
            IconCandidate {
                key: "a-id1".into(),
                path: "C:\\Apps\\A.exe".into(),
            },
            IconCandidate {
                key: "a-id2".into(),
                path: "c:\\apps\\a.exe".into(),
            },
            IconCandidate {
                key: "explorer-id".into(),
                path: "C:\\Windows\\EXPLORER.EXE".into(),
            },
        ];
        let mut resolved = Vec::new();
        let apps = group_icons(&windows, icons, |path| {
            resolved.push(path.to_string());
            format!("name:{path}")
        });

        assert_eq!(apps.len(), 2);
        assert_eq!(apps[0].path, "C:\\Apps\\A.exe");
        assert_eq!(apps[0].name, "name:C:\\Apps\\A.exe");
        assert_eq!(apps[0].tray_ids, ["a-id1", "a-id2"]);
        assert_eq!(apps[0].window_handles, [10, 11]);
        assert_eq!(apps[1].path, "C:\\Apps\\z.exe");
        assert_eq!(apps[1].tray_ids, ["z-id"]);
        assert_eq!(resolved, ["C:\\Apps\\z.exe", "C:\\Apps\\A.exe"]);
    }
}
