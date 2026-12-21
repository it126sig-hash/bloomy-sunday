use super::{hwnd_from_handle, item_key, read_items, DockWindow};
use ethra_core::types::AppInfo;
use slint::ComponentHandle;
use std::{process::Command, rc::Rc};
use windows::{
    core::{Result, HSTRING},
    Win32::{
        Foundation::{HWND, POINT},
        UI::WindowsAndMessaging::*,
    },
};

struct Menu(HMENU);
impl Drop for Menu {
    fn drop(&mut self) {
        unsafe {
            let _ = DestroyMenu(self.0);
        }
    }
}
impl Menu {
    fn new() -> Result<Self> {
        unsafe { CreatePopupMenu().map(Self) }
    }
    fn add(&self, id: usize, label: &str) -> Result<()> {
        unsafe { AppendMenuW(self.0, MF_STRING, id, &HSTRING::from(label)) }
    }
    fn show(&self, owner: HWND) -> Result<usize> {
        let mut point = POINT::default();
        unsafe {
            GetCursorPos(&mut point)?;
            let _ = SetForegroundWindow(owner);
            Ok(TrackPopupMenu(
                self.0,
                TPM_RETURNCMD | TPM_RIGHTBUTTON,
                point.x,
                point.y,
                None,
                owner,
                None,
            )
            .0 as usize)
        }
    }
}

fn targets(app: &AppInfo) -> Vec<(isize, String)> {
    let mut list = app.all_hwnds.clone().unwrap_or_default();
    if list.is_empty() {
        if let Some(h) = app.hwnd {
            list.push((h, app.name.clone()));
        }
    }
    list
}

fn choose(owner: HWND, pinned: bool, windows: &[(isize, String)]) -> Result<usize> {
    let menu = Menu::new()?;
    menu.add(1, "Run app again")?;
    match windows.len() {
        0 => unsafe { AppendMenuW(menu.0, MF_GRAYED, 3, &HSTRING::from("Close"))? },
        1 => menu.add(3, "Close")?,
        _ => {
            let sub = Menu::new()?;
            for (i, (_, title)) in windows.iter().enumerate() {
                sub.add(i + 3, &format!("{}  {}", i + 1, title.replace('&', "&&")))?;
            }
            unsafe {
                AppendMenuW(menu.0, MF_POPUP, sub.0 .0 as usize, &HSTRING::from("Close"))?;
            }
            std::mem::forget(sub); // Parent menu now owns this submenu.
        }
    }
    menu.add(
        2,
        if pinned {
            "Unpin from dock"
        } else {
            "Pin to dock"
        },
    )?;
    menu.show(owner)
}

fn settings(managed: bool) -> bool {
    if managed {
        crate::launcher::request_settings().is_ok()
    } else {
        std::env::current_exe()
            .and_then(|exe| Command::new(exe).arg("--settings").spawn())
            .is_ok()
    }
}

pub(super) fn launch(app: &AppInfo, managed: bool) {
    let path = &app.path;
    let launched = if path == "bloom-settings" {
        settings(managed)
    } else if path.contains('!')
        || ethra_core::dock::chrome_web_app_id(path).is_some()
        || path.contains("._crx_")
    {
        Command::new("explorer.exe")
            .arg(format!(r"shell:AppsFolder\{path}"))
            .spawn()
            .is_ok()
    } else if let Some(id) = app.profile_id.as_deref().filter(|s| !s.is_empty()) {
        Command::new(path)
            .arg(format!("--profile-directory={id}"))
            .arg("--new-window")
            .spawn()
            .is_ok()
    } else {
        ethra_win32::alttab::launch_new_instance(path)
    };
    if !launched {
        eprintln!("Dock could not launch {}", app.name);
    }
}

fn system_menu(owner: HWND, managed: bool) -> Result<()> {
    let menu = Menu::new()?;
    menu.add(1, "Task Manager")?;
    menu.add(2, "Settings")?;
    menu.add(3, "Quit Ethra")?;
    let success = match menu.show(owner)? {
        1 => Command::new("taskmgr.exe").spawn().is_ok(),
        2 => settings(managed),
        3 if managed => crate::launcher::request_quit().is_ok(),
        3 => slint::quit_event_loop().is_ok(),
        _ => true,
    };
    if !success {
        unsafe {
            let _ = MessageBoxW(
                Some(owner),
                &HSTRING::from("Could not complete this action."),
                &HSTRING::from("Ethra"),
                MB_ICONERROR,
            );
        }
    }
    Ok(())
}

pub(super) fn install(window: &DockWindow, managed: bool, dismiss: Rc<dyn Fn()>) {
    let weak = window.as_weak();
    let dismiss_system = dismiss.clone();
    window.on_dock_menu(move || {
        let Some(window) = weak.upgrade() else { return };
        let Some(owner) = hwnd_from_handle(&window.window().window_handle()) else {
            return;
        };
        dismiss_system();
        if let Err(error) = system_menu(owner, managed) {
            eprintln!("Dock menu failed: {error}");
        }
    });
    let weak = window.as_weak();
    window.on_app_menu(move |key| {
        let Some(window) = weak.upgrade() else { return };
        let Some(owner) = hwnd_from_handle(&window.window().window_handle()) else {
            return;
        };
        dismiss();
        let lookup = || {
            read_items(None)
                .into_iter()
                .find(|i| item_key(&i.app) == key.as_str())
        };
        let Some(item) = lookup() else { return };
        let windows = targets(&item.app);
        match choose(owner, item.pinned, &windows) {
            Ok(0) => {}
            Ok(1) => launch(&item.app, managed),
            Ok(2) => window.invoke_toggle_pin(key),
            Ok(id) => {
                if let Some((hwnd, _)) = windows.get(id - 3) {
                    // The user can close a window while the native menu is open.
                    if lookup().is_some_and(|i| targets(&i.app).iter().any(|(h, _)| h == hwnd)) {
                        ethra_win32::alttab::close_window(*hwnd);
                    }
                }
            }
            Err(e) => eprintln!("Dock menu failed: {e}"),
        }
    });
}
