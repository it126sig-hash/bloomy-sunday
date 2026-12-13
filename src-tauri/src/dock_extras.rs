use tauri::AppHandle;

use crate::utils::get_setting_str;
#[allow(unused_imports)]
pub use ethra_core::dock_extras::{
    drive_display_name, parse_custom_folders, parse_enabled_folders, CustomFolder, DockExtra,
    DRIVE_CDROM, DRIVE_FIXED, DRIVE_RAMDISK, DRIVE_REMOTE, DRIVE_REMOVABLE,
};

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

#[tauri::command]
pub async fn open_dock_extra(kind: String, path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        ethra_win32::dock_extras::open_dock_extra(&kind, &path)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn eject_dock_extra(path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || ethra_win32::dock_extras::eject_dock_extra(&path))
        .await
        .map_err(|e| e.to_string())?
}
