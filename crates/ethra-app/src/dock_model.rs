use ethra_core::dock::{is_same_app, item_key};
use ethra_core::types::AppInfo;

#[derive(Clone)]
pub struct DockItem {
    pub app: AppInfo,
    pub pinned: bool,
    pub focused: bool,
}

fn matches_pin(pin: &AppInfo, running: &AppInfo) -> bool {
    if is_same_app(pin, running) {
        return true;
    }
    // The legacy Edge default pin is an executable identifier while enumerated
    // browser windows have full paths. Only match a plain browser host, never a PWA.
    pin.path.eq_ignore_ascii_case("msedge")
        && pin.profile_id.is_none()
        && running
            .executable
            .as_deref()
            .is_some_and(|exe| exe.eq_ignore_ascii_case("msedge.exe"))
        && running.name.eq_ignore_ascii_case("Microsoft Edge")
}

fn contains_foreground(app: &AppInfo, foreground: isize) -> bool {
    foreground != 0
        && (app.hwnd == Some(foreground)
            || app
                .all_hwnds
                .as_ref()
                .is_some_and(|windows| windows.iter().any(|(hwnd, _)| *hwnd == foreground)))
}

pub fn combine_apps(pins: &[AppInfo], running: &[AppInfo], foreground: isize) -> Vec<DockItem> {
    let mut used = vec![false; running.len()];
    let mut items = Vec::with_capacity(pins.len() + running.len());
    for pin in pins {
        let mut app = pin.clone();
        let mut focused = false;
        if let Some((index, active)) = running
            .iter()
            .enumerate()
            .find(|(index, active)| !used[*index] && matches_pin(pin, active))
        {
            used[index] = true;
            app.is_running = true;
            app.hwnd = active.hwnd;
            app.all_hwnds = active.all_hwnds.clone();
            focused = contains_foreground(active, foreground);
        } else {
            app.is_running = false;
            app.hwnd = None;
            app.all_hwnds = None;
        }
        items.push(DockItem {
            app,
            pinned: true,
            focused,
        });
    }
    for (index, app) in running.iter().enumerate() {
        if !used[index] {
            items.push(DockItem {
                app: app.clone(),
                pinned: false,
                focused: contains_foreground(app, foreground),
            });
        }
    }
    items
}

pub fn item_signature(items: &[DockItem]) -> Vec<(String, String, bool, bool)> {
    items
        .iter()
        .map(|item| {
            (
                item_key(&item.app),
                serde_json::to_string(&item.app).unwrap_or_default(),
                item.pinned,
                item.focused,
            )
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(name: &str, path: &str, hwnd: Option<isize>) -> AppInfo {
        AppInfo {
            name: name.into(),
            path: path.into(),
            hwnd,
            is_running: hwnd.is_some(),
            ..Default::default()
        }
    }

    #[test]
    fn pins_keep_order_and_attach_windows() {
        let pins = [
            app("Notepad", "notepad.exe", None),
            app("Calculator", "calc.exe", None),
        ];
        let running = [
            app("Calculator", "C:\\Windows\\calc.exe", Some(12)),
            app("Other", "other.exe", Some(13)),
        ];
        let items = combine_apps(&pins, &running, 12);
        assert_eq!(
            items
                .iter()
                .map(|item| item.app.name.as_str())
                .collect::<Vec<_>>(),
            ["Notepad", "Calculator", "Other"]
        );
        assert!(!items[0].app.is_running);
        assert!(items[1].app.is_running && items[1].focused);
        assert!(!items[2].pinned);
    }

    #[test]
    fn browser_host_pin_does_not_swallow_pwa() {
        let mut edge = app(
            "Microsoft Edge",
            r"C:\\Program Files\\Edge\\msedge.exe",
            Some(10),
        );
        edge.executable = Some("msedge.exe".into());
        let pwa = app("Chat", "MSEdge.app.chat", Some(11));
        let mut pin = app("Microsoft Edge", "msedge", None);
        pin.executable = Some("msedge.exe".into());
        let items = combine_apps(&[pin], &[pwa, edge], 10);
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].app.hwnd, Some(10));
        assert_eq!(items[1].app.hwnd, Some(11));
    }
}
