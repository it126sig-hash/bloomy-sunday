//! Tauri adapters for tray discovery and native icon interaction.
use windows::Win32::Foundation::RECT;

pub use ethra_core::tray::TrayApp;

pub fn enumerate() -> Vec<TrayApp> {
    ethra_win32::tray::enumerate_with_name_resolver(|path| {
        crate::commands::app_display_name(path, None)
    })
}

struct TauriTrayHost;

impl ethra_win32::tray::TrayHost for TauriTrayHost {
    fn is_shutting_down(&self) -> bool {
        crate::state::SHUTTING_DOWN.load(std::sync::atomic::Ordering::Relaxed)
    }

    fn taskbar_is_hidden(&self) -> bool {
        crate::state::NATIVE_TASKBAR_HIDDEN.load(std::sync::atomic::Ordering::Relaxed)
    }

    fn original_tray_rect(&self) -> Option<RECT> {
        crate::utils::ORIGINAL_TRAY_RECT
            .lock()
            .ok()
            .and_then(|rect| *rect)
    }

    fn try_begin_interaction(&self) -> bool {
        !crate::state::TRAY_INTERACTION_ACTIVE.swap(true, std::sync::atomic::Ordering::SeqCst)
    }

    fn set_interaction_active(&self, active: bool) {
        crate::state::TRAY_INTERACTION_ACTIVE.store(active, std::sync::atomic::Ordering::SeqCst);
    }

    fn restore_taskbar(&self) {
        crate::utils::set_taskbar_visibility(true, true);
    }

    fn process_image_path(&self, pid: u32) -> Option<String> {
        unsafe { crate::commands::process_image_path(pid) }
    }

    fn friendly_process_name(&self, path: &str) -> String {
        unsafe { crate::commands::friendly_process_name(path) }
    }
}

pub fn interact(key: &str, context_menu: bool) -> Result<(), String> {
    ethra_win32::tray::interact(key, context_menu, &TauriTrayHost)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "read-only check against the current Windows desktop"]
    fn live_tray_discovery() {
        let apps = enumerate();
        for app in &apps {
            assert!(!app.path.is_empty());
            assert!(!app.tray_ids.is_empty());
        }
        println!("{} live tray apps", apps.len());
    }
}
