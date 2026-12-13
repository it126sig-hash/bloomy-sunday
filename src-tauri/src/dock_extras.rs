use tauri::AppHandle;
use windows::core::PCWSTR;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use crate::utils::get_setting_str;
#[allow(unused_imports)]
pub use ethra_core::dock_extras::{
    drive_display_name, parse_custom_folders, parse_enabled_folders, CustomFolder, DockExtra,
    DRIVE_CDROM, DRIVE_FIXED, DRIVE_RAMDISK, DRIVE_REMOTE, DRIVE_REMOVABLE,
};

fn to_wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

#[tauri::command]
pub async fn get_dock_extras(app: AppHandle) -> Vec<DockExtra> {
    let position =
        get_setting_str(&app, "bloom-dock-extras-position").unwrap_or_else(|| "off".into());
    if position != "left" && position != "right" {
        return Vec::new();
    }
    let drives_enabled = get_setting_str(&app, "bloom-dock-extras-drives")
        .unwrap_or_else(|| "true".into())
        != "false";
    let bin_enabled = get_setting_str(&app, "bloom-dock-extras-recycle-bin")
        .unwrap_or_else(|| "true".into())
        != "false";
    let folders =
        get_setting_str(&app, "bloom-dock-extras-folders").unwrap_or_else(|| "downloads".into());
    let custom =
        get_setting_str(&app, "bloom-dock-extras-custom-folders").unwrap_or_else(|| "[]".into());

    tauri::async_runtime::spawn_blocking(move || {
        ethra_win32::dock_extras::list_dock_extras(drives_enabled, &folders, &custom, bin_enabled)
    })
    .await
    .unwrap_or_default()
}

fn shell_execute(file: &str, params: Option<&str>, verb: &str) -> Result<(), String> {
    use windows::Win32::UI::Shell::ShellExecuteW;
    let file_wide = to_wide(file);
    let verb_wide = to_wide(verb);
    let params_wide = params.map(to_wide);
    let result = unsafe {
        ShellExecuteW(
            None,
            PCWSTR(verb_wide.as_ptr()),
            PCWSTR(file_wide.as_ptr()),
            params_wide
                .as_ref()
                .map_or(PCWSTR::null(), |p| PCWSTR(p.as_ptr())),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };
    if result.0 as usize <= 32 {
        return Err(format!("Could not open {}", file));
    }
    Ok(())
}

#[tauri::command]
pub async fn open_dock_extra(kind: String, path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        if kind == "recycle-bin" {
            shell_execute("explorer.exe", Some("shell:RecycleBinFolder"), "open")
        } else if path.starts_with("shell:") {
            shell_execute("explorer.exe", Some(&path), "open")
        } else {
            shell_execute(&path, None, "open")
        }
    })
    .await
    .map_err(|e| e.to_string())?
}
/// Ejects a drive the same way Explorer's context menu does: the "Eject" verb
/// on the drive's `FolderItem` (CSIDL 17 = This PC). `ShellExecuteW` has no
/// usable "eject" verb for drives, and Shell.Application is an in-proc
/// Apartment-threaded server, so this must run on a fresh STA thread — a
/// blocking-pool thread may already be MTA from other commands.
fn eject_drive_on_sta_thread(root: String) -> Result<(), String> {
    let failure = root.clone();
    std::thread::spawn(move || {
        use windows::core::BSTR;
        use windows::Win32::System::Com::{
            CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_APARTMENTTHREADED,
        };
        use windows::Win32::System::Variant::VARIANT;
        use windows::Win32::UI::Shell::{Folder, FolderItem, IShellDispatch, Shell};

        let com_initialized = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok() };
        let result = unsafe {
            (|| -> windows::core::Result<()> {
                let shell: IShellDispatch = CoCreateInstance(&Shell, None, CLSCTX_ALL)?;
                let drives: Folder = shell.NameSpace(&VARIANT::from(17i32))?;
                let item: FolderItem =
                    drives.ParseName(&BSTR::from(root.trim_end_matches('\\')))?;
                item.InvokeVerb(&VARIANT::from("Eject"))
            })()
        };
        if com_initialized {
            unsafe { CoUninitialize() };
        }
        result.map_err(|_| format!("Could not eject {}", root))
    })
    .join()
    .unwrap_or_else(|_| Err(format!("Could not eject {}", failure)))
}

#[tauri::command]
pub async fn eject_dock_extra(path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        eject_drive_on_sta_thread(path.clone()).or_else(|_| {
            shell_execute(&path, None, "eject").map_err(|_| format!("Could not eject {}", path))
        })
    })
    .await
    .map_err(|e| e.to_string())?
}
