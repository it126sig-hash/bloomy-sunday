use super::preview::{contains, window_rect};
use crate::notch::{current_local_date, month_grid, month_label, CalendarDate};
use crate::{DockQuickPanelWindow, DockSystemRow, DockWindow};
use ethra_core::types::ScreenRect;
use ethra_win32::dock_quick_system::{DockQuickSystem, QuickCommand, QuickSnapshot, QuickTab};
use ethra_win32::notifications::open_action_center;
use ethra_win32::window::{apply_overlay_styles, get_target_monitor_rect, hwnd_from_handle};
use slint::winit_030::{winit::platform::windows::WindowExtWindows, WinitWindowAccessor};
use slint::{
    CloseRequestResponse, ComponentHandle, Model, PhysicalPosition, PhysicalSize, Timer, TimerMode,
    VecModel,
};
use std::cell::RefCell;
use std::collections::HashSet;
use std::error::Error;
use std::rc::Rc;
use std::time::{Duration, Instant};
use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::{POINT, RECT};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, SW_SHOWNORMAL};

const WIDTH: f32 = 320.0;
const BOTTOM_MARGIN: f32 = 16.0;
const PANEL_POLL: Duration = Duration::from_millis(35);
const RAIL_POLL: Duration = Duration::from_millis(250);

pub(super) struct QuickPanel {
    window: DockQuickPanelWindow,
    system: DockQuickSystem,
    timer: Timer,
    calendar: CalendarDate,
    today: CalendarDate,
    wifi_saved: HashSet<String>,
    wifi_rows: Rc<VecModel<DockSystemRow>>,
    bluetooth_rows: Rc<VecModel<DockSystemRow>>,
    power_rows: Rc<VecModel<DockSystemRow>>,
    placement: Option<Placement>,
    button_was_down: bool,
    message: Option<(String, Instant)>,
}

#[derive(Clone, Copy, PartialEq)]
struct Placement {
    rail: RECT,
    scale: f32,
    height: f32,
}

pub(super) fn install(
    dock: &DockWindow,
    dismiss_preview: impl Fn() + 'static,
) -> Result<Rc<RefCell<QuickPanel>>, Box<dyn Error>> {
    let popup = DockQuickPanelWindow::new()?;
    let today = local_calendar_date();
    let wifi_rows = Rc::new(VecModel::default());
    let bluetooth_rows = Rc::new(VecModel::default());
    let power_rows = Rc::new(VecModel::default());
    popup.set_wifi_rows(wifi_rows.clone().into());
    popup.set_bluetooth_rows(bluetooth_rows.clone().into());
    popup.set_power_rows(power_rows.clone().into());
    let panel = Rc::new(RefCell::new(QuickPanel {
        window: popup.clone_strong(),
        system: DockQuickSystem::start()?,
        timer: Timer::default(),
        calendar: today,
        today,
        wifi_saved: HashSet::new(),
        wifi_rows,
        bluetooth_rows,
        power_rows,
        placement: None,
        button_was_down: false,
        message: None,
    }));
    let rail = dock.as_weak();
    let weak = Rc::downgrade(&panel);
    panel
        .borrow()
        .timer
        .start(TimerMode::Repeated, RAIL_POLL, move || {
            if let (Some(panel), Some(dock)) = (weak.upgrade(), rail.upgrade()) {
                panel.borrow_mut().tick(&dock);
            }
        });

    let rail = dock.as_weak();
    let weak = Rc::downgrade(&panel);
    dock.on_system_tab(move |tab| {
        if let (Some(panel), Some(dock)) = (weak.upgrade(), rail.upgrade()) {
            let mut panel = panel.borrow_mut();
            if dock.get_active_system_tab() == tab {
                panel.close(&dock);
            } else {
                dismiss_preview();
                panel.open(&dock, tab);
            }
        }
    });

    let rail = dock.as_weak();
    let weak = Rc::downgrade(&panel);
    dock.on_open_notifications(move || {
        if let (Some(panel), Some(dock)) = (weak.upgrade(), rail.upgrade()) {
            panel.borrow_mut().close(&dock);
        }
        if let Err(error) = open_action_center() {
            eprintln!("Dock couldn't open Windows notifications: {error}");
        }
    });

    let rail = dock.as_weak();
    let weak = Rc::downgrade(&panel);
    popup.on_select_tab(move |tab| {
        if let (Some(panel), Some(dock)) = (weak.upgrade(), rail.upgrade()) {
            if dock.get_active_system_tab() != tab {
                panel.borrow_mut().open(&dock, tab);
            }
        }
    });

    let rail = dock.as_weak();
    let weak = Rc::downgrade(&panel);
    let close = move || {
        if let (Some(panel), Some(dock)) = (weak.upgrade(), rail.upgrade()) {
            panel.borrow_mut().close(&dock);
        }
    };
    popup.on_close_panel(close.clone());
    popup.window().on_close_requested(move || {
        close();
        CloseRequestResponse::KeepWindowShown
    });

    let rail = dock.as_weak();
    let weak = Rc::downgrade(&panel);
    popup.on_action(move |action| {
        if let (Some(panel), Some(dock)) = (weak.upgrade(), rail.upgrade()) {
            panel.borrow_mut().action(&dock, action.as_str());
        }
    });

    let rail = dock.as_weak();
    let weak = Rc::downgrade(&panel);
    popup.on_activate_row(move |tab, id| {
        if let (Some(panel), Some(dock)) = (weak.upgrade(), rail.upgrade()) {
            panel.borrow_mut().activate_row(&dock, tab, id.as_str());
        }
    });

    let weak = Rc::downgrade(&panel);
    popup.on_change_volume(move |level| {
        if let Some(panel) = weak.upgrade() {
            panel.borrow_mut().send(QuickCommand::SetVolume(level));
        }
    });

    let weak = Rc::downgrade(&panel);
    popup.on_change_brightness(move |level| {
        if let Some(panel) = weak.upgrade() {
            panel.borrow_mut().send(QuickCommand::SetBrightness(level));
        }
    });

    let weak = Rc::downgrade(&panel);
    popup.on_shift_month(move |direction| {
        if let Some(panel) = weak.upgrade() {
            let mut panel = panel.borrow_mut();
            panel.calendar.shift_month(direction.signum());
            panel.render_calendar();
        }
    });
    Ok(panel)
}

impl QuickPanel {
    fn open(&mut self, dock: &DockWindow, tab: i32) {
        let Some(kind) = tab_kind(tab) else { return };
        self.message = None;
        self.window.set_status_message("".into());
        self.window.set_tab(tab);
        self.reset_rows(kind);
        if kind == QuickTab::Calendar {
            self.today = local_calendar_date();
            self.calendar = self.today;
            self.render_calendar();
        }
        let Some(rail) = window_rect(dock.window()) else {
            return;
        };
        self.place(dock, rail);
        if !self.window.window().is_visible() {
            if !show_panel(&self.window) {
                self.close(dock);
                return;
            }
            // Winit can apply its initial native bounds when the window is shown.
            self.placement = None;
        }
        self.button_was_down = pointer_pressed();
        self.timer.set_interval(PANEL_POLL);
        dock.set_active_system_tab(tab);
        self.send(QuickCommand::SetTab(Some(kind)));
    }

    fn close(&mut self, dock: &DockWindow) {
        if dock.get_active_system_tab() >= 0 || self.window.window().is_visible() {
            let _ = self.window.hide();
            self.placement = None;
            self.timer.set_interval(RAIL_POLL);
            dock.set_active_system_tab(-1);
            let _ = self.system.send(QuickCommand::SetTab(None));
        }
    }

    fn tick(&mut self, dock: &DockWindow) {
        if let Some(snapshot) = self.system.take_snapshot() {
            self.apply_snapshot(dock, snapshot);
            if dock.get_active_system_tab() == 4 {
                let today = local_calendar_date();
                if today != self.today {
                    self.today = today;
                    self.render_calendar();
                }
            }
        }
        if let Some(error) = self.system.take_error() {
            self.report_error(error);
        }
        if dock.get_active_system_tab() < 0 {
            return;
        }
        let Some(rail) = window_rect(dock.window()) else {
            self.close(dock);
            return;
        };
        self.place(dock, rail);
        let down = pointer_pressed();
        if down && !self.button_was_down {
            let mut pointer = POINT::default();
            if unsafe { GetCursorPos(&mut pointer) }.is_ok()
                && !contains(rail, pointer)
                && !window_rect(self.window.window()).is_some_and(|rect| contains(rect, pointer))
            {
                self.close(dock);
            }
        }
        self.button_was_down = down;
        self.refresh_status();
    }

    fn place(&mut self, dock: &DockWindow, rail: RECT) {
        let placement = Placement {
            rail,
            scale: dock.window().scale_factor(),
            height: self.window.get_panel_height(),
        };
        if self.placement == Some(placement) {
            return;
        }
        self.placement = Some(placement);
        let bounds = panel_bounds(placement, get_target_monitor_rect(Some("primary")));
        let window = self.window.window();
        window.set_size(PhysicalSize::new(
            (bounds.right - bounds.left) as u32,
            (bounds.bottom - bounds.top) as u32,
        ));
        window.set_position(PhysicalPosition::new(bounds.left, bounds.top));
    }

    fn reset_rows(&mut self, kind: QuickTab) {
        match kind {
            QuickTab::Wifi => {
                self.wifi_saved.clear();
                self.wifi_rows.set_vec(Vec::new());
                self.window.set_wifi_message("Loading networks…".into());
            }
            QuickTab::Bluetooth => {
                self.bluetooth_rows.set_vec(Vec::new());
                self.window.set_bluetooth_message("Loading devices…".into());
            }
            QuickTab::Battery => {
                self.power_rows.set_vec(Vec::new());
                self.window.set_power_message("Loading power plans…".into());
            }
            QuickTab::Control | QuickTab::Calendar => (),
        }
    }

    fn apply_snapshot(&mut self, dock: &DockWindow, snapshot: QuickSnapshot) {
        let battery = if snapshot.battery.present {
            i32::from(snapshot.battery.percent)
        } else {
            -1
        };
        dock.set_wifi_enabled(snapshot.wifi_enabled);
        dock.set_bluetooth_enabled(snapshot.bluetooth_enabled);
        dock.set_battery_percent(battery);
        dock.set_battery_charging(snapshot.battery.charging);
        self.window.set_wifi_enabled(snapshot.wifi_enabled);
        self.window
            .set_bluetooth_enabled(snapshot.bluetooth_enabled);
        self.window.set_battery_percent(battery);
        self.window.set_battery_charging(snapshot.battery.charging);
        if snapshot.tab != tab_kind(dock.get_active_system_tab()) {
            return;
        }
        match snapshot.tab {
            Some(QuickTab::Wifi) => self.render_wifi(snapshot),
            Some(QuickTab::Bluetooth) => self.render_bluetooth(snapshot),
            Some(QuickTab::Battery) => self.render_power(snapshot),
            Some(QuickTab::Control) => {
                self.window
                    .set_wifi_name(snapshot.wifi_name.unwrap_or_default().into());
                if let Some(volume) = snapshot.volume {
                    self.window.set_volume(volume);
                }
                self.window
                    .set_brightness(snapshot.brightness.unwrap_or(-1));
            }
            _ => (),
        }
    }

    fn render_wifi(&mut self, snapshot: QuickSnapshot) {
        self.wifi_saved.clear();
        let (message, rows) = match snapshot.wifi_networks {
            Some(Ok(list)) if list.location_denied => (
                "Windows location access is required to list nearby networks".into(),
                Vec::new(),
            ),
            Some(Ok(list)) => {
                let connected_details = [list.local_ip.as_deref(), list.vpn_name.as_deref()];
                let mut rows = Vec::with_capacity(list.networks.len());
                for network in list.networks {
                    let secured = network.security != "open";
                    let detail = if network.connected {
                        let mut parts = vec!["Connected"];
                        parts.extend(connected_details.into_iter().flatten());
                        parts.join(" · ")
                    } else if network.saved {
                        "Saved".into()
                    } else if secured {
                        "Secured".into()
                    } else {
                        "Open network".into()
                    };
                    if network.saved || network.connected {
                        self.wifi_saved.insert(network.ssid.clone());
                    }
                    rows.push(DockSystemRow {
                        id: network.ssid.as_str().into(),
                        title: network.ssid.into(),
                        detail: detail.into(),
                        active: network.connected,
                        actionable: true,
                        secured,
                    });
                }
                (empty_message(&rows, "No nearby Wi-Fi networks"), rows)
            }
            Some(Err(error)) => (friendly_error(error), Vec::new()),
            None => ("Wi-Fi is off".into(), Vec::new()),
        };
        self.window.set_wifi_message(message.into());
        update_rows(&self.wifi_rows, rows);
    }

    fn render_bluetooth(&self, snapshot: QuickSnapshot) {
        let (message, rows): (_, Vec<_>) = match snapshot.bluetooth_devices {
            Some(Ok(devices)) => {
                let rows: Vec<_> = devices
                    .into_iter()
                    .map(|device| {
                        let connection = if device.connected {
                            "Connected"
                        } else {
                            "Not connected"
                        };
                        let detail = device.battery.map_or_else(
                            || connection.to_string(),
                            |battery| format!("{connection} · {battery}%"),
                        );
                        DockSystemRow {
                            id: device.id.into(),
                            title: device.name.into(),
                            detail: detail.into(),
                            active: device.connected,
                            actionable: device.can_connect,
                            secured: false,
                        }
                    })
                    .collect();
                (empty_message(&rows, "No paired Bluetooth devices"), rows)
            }
            Some(Err(error)) => (friendly_error(error), Vec::new()),
            None => ("Bluetooth is off".into(), Vec::new()),
        };
        self.window.set_bluetooth_message(message.into());
        update_rows(&self.bluetooth_rows, rows);
    }

    fn render_power(&self, snapshot: QuickSnapshot) {
        let (message, rows): (_, Vec<_>) = match snapshot.power_plans {
            Some(Ok(plans)) => {
                let rows: Vec<_> = plans
                    .into_iter()
                    .map(|plan| DockSystemRow {
                        id: plan.id.into(),
                        title: plan.name.into(),
                        active: plan.active,
                        actionable: !plan.active,
                        ..Default::default()
                    })
                    .collect();
                (empty_message(&rows, "No Windows power plans"), rows)
            }
            Some(Err(error)) => (friendly_error(error), Vec::new()),
            None => ("Windows power plans unavailable".into(), Vec::new()),
        };
        self.window.set_power_message(message.into());
        update_rows(&self.power_rows, rows);
    }

    fn render_calendar(&self) {
        let CalendarDate { year, month, .. } = self.calendar;
        let today = if (year, month) == (self.today.year, self.today.month) {
            self.today.day
        } else {
            0
        };
        self.window
            .set_calendar_label(month_label(year, month).into());
        self.window
            .set_calendar_days(Rc::new(VecModel::from(month_grid(year, month))).into());
        self.window.set_calendar_today(today);
    }

    fn activate_row(&mut self, dock: &DockWindow, tab: i32, id: &str) {
        if tab != dock.get_active_system_tab() || self.system.is_busy() {
            return;
        }
        let rows = match tab_kind(tab) {
            Some(QuickTab::Bluetooth) => self.window.get_bluetooth_rows(),
            Some(QuickTab::Wifi) => self.window.get_wifi_rows(),
            Some(QuickTab::Battery) => self.window.get_power_rows(),
            _ => return,
        };
        if !rows.iter().any(|row| row.id == id && row.actionable) {
            return;
        }
        match tab_kind(tab) {
            Some(QuickTab::Wifi) if !self.wifi_saved.contains(id) => {
                self.open_target(dock, w!("ms-settings:network-wifi"))
            }
            Some(QuickTab::Wifi) => self.send(QuickCommand::WifiSelect(id.into())),
            Some(QuickTab::Bluetooth) => self.send(QuickCommand::BluetoothSelect(id.into())),
            Some(QuickTab::Battery) => self.send(QuickCommand::SetPowerPlan(id.into())),
            _ => (),
        }
    }

    fn action(&mut self, dock: &DockWindow, action: &str) {
        let command = match action {
            "wifi-toggle" => QuickCommand::WifiToggle,
            "wifi-scan" => QuickCommand::WifiScan,
            "bluetooth-toggle" => QuickCommand::BluetoothToggle,
            "today" => {
                self.today = local_calendar_date();
                self.calendar = self.today;
                self.render_calendar();
                return;
            }
            _ => {
                let target = match action {
                    "wifi-settings" => w!("ms-settings:network-wifi"),
                    "bluetooth-settings" | "bluetooth-add" => w!("ms-settings:bluetooth"),
                    "power-settings" => w!("ms-settings:powersleep"),
                    "focus" => w!("ms-settings:quiethours"),
                    "settings" => w!("ms-settings:"),
                    "task-manager" => w!("Taskmgr.exe"),
                    "control-panel" => w!("control.exe"),
                    _ => return,
                };
                self.open_target(dock, target);
                return;
            }
        };
        if !self.system.is_busy() {
            self.send(command);
        }
    }

    fn open_target(&mut self, dock: &DockWindow, target: PCWSTR) {
        let result = unsafe {
            ShellExecuteW(
                None,
                w!("open"),
                target,
                PCWSTR::null(),
                PCWSTR::null(),
                SW_SHOWNORMAL,
            )
        };
        if result.0 as usize > 32 {
            self.close(dock);
        } else {
            self.report_error("Windows couldn't open this system tool".into());
        }
    }

    fn send(&mut self, command: QuickCommand) {
        self.message = None;
        if let Err(error) = self.system.send(command) {
            self.report_error(error);
        }
    }

    fn report_error(&mut self, error: String) {
        self.message = Some((
            friendly_error(error),
            Instant::now() + Duration::from_secs(5),
        ));
    }

    fn refresh_status(&mut self) {
        if self
            .message
            .as_ref()
            .is_some_and(|(_, until)| Instant::now() >= *until)
        {
            self.message = None;
        }
        let message = if let Some((message, _)) = &self.message {
            message
        } else if self.system.is_busy() {
            "Updating Windows settings…"
        } else {
            ""
        };
        if self.window.get_status_message() != message {
            self.window.set_status_message(message.into());
        }
    }
}

fn tab_kind(tab: i32) -> Option<QuickTab> {
    match tab {
        0 => Some(QuickTab::Bluetooth),
        1 => Some(QuickTab::Wifi),
        2 => Some(QuickTab::Battery),
        3 => Some(QuickTab::Control),
        4 => Some(QuickTab::Calendar),
        _ => None,
    }
}

fn local_calendar_date() -> CalendarDate {
    let (year, month, day) = current_local_date();
    CalendarDate { year, month, day }
}

fn friendly_error(error: String) -> String {
    match error.as_str() {
        "no-adapter" => "No Wi-Fi adapter found".into(),
        "not-found" => "The device is no longer available".into(),
        "unsupported" => "This action is unavailable for the selected device".into(),
        "timeout" => "Windows didn't finish connecting in time".into(),
        _ => error,
    }
}

fn empty_message(rows: &[DockSystemRow], message: &str) -> String {
    if rows.is_empty() {
        message.into()
    } else {
        String::new()
    }
}

fn update_rows(model: &VecModel<DockSystemRow>, rows: Vec<DockSystemRow>) {
    if model.row_count() != rows.len() {
        model.set_vec(rows);
        return;
    }
    for (index, row) in rows.into_iter().enumerate() {
        if model.row_data(index).as_ref() != Some(&row) {
            model.set_row_data(index, row);
        }
    }
}

fn pointer_pressed() -> bool {
    [VK_LBUTTON, VK_RBUTTON]
        .into_iter()
        .any(|key| unsafe { GetAsyncKeyState(key.0.into()) } < 0)
}

fn panel_bounds(placement: Placement, monitor: ScreenRect) -> RECT {
    let monitor_right = monitor.x + monitor.width.max(1);
    let monitor_bottom = monitor.y + monitor.height.max(1);
    let left = placement.rail.right.clamp(monitor.x, monitor_right - 1);
    let width = ((WIDTH * placement.scale).round() as i32).clamp(1, monitor_right - left);
    let height =
        ((placement.height * placement.scale).round() as i32).clamp(1, monitor.height.max(1));
    let margin = (BOTTOM_MARGIN * placement.scale).round() as i32;
    let bottom = (placement.rail.bottom - margin).clamp(monitor.y + height, monitor_bottom);
    RECT {
        left,
        right: left + width,
        top: bottom - height,
        bottom,
    }
}

fn show_panel(popup: &DockQuickPanelWindow) -> bool {
    let window = popup.window();
    let Some(hwnd) = hwnd_from_handle(&window.window_handle()) else {
        return false;
    };
    window.with_winit_window(|native| native.set_skip_taskbar(true));
    apply_overlay_styles(hwnd);
    if popup.show().is_err() {
        return false;
    }
    apply_overlay_styles(hwnd);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn places_panel_alongside_rail_using_physical_pixels() {
        let rail = RECT {
            left: -1920,
            top: -100,
            right: -1848,
            bottom: 980,
        };
        let monitor = ScreenRect {
            x: -1920,
            y: -100,
            width: 1920,
            height: 1080,
        };
        let bounds = panel_bounds(
            Placement {
                rail,
                scale: 1.5,
                height: 384.0,
            },
            monitor,
        );
        assert_eq!(
            bounds,
            RECT {
                left: -1848,
                top: 380,
                right: -1368,
                bottom: 956
            }
        );
    }

    #[test]
    fn clamps_panel_to_small_monitor() {
        let rail = RECT {
            left: 0,
            top: 0,
            right: 48,
            bottom: 300,
        };
        let monitor = ScreenRect {
            x: 0,
            y: 0,
            width: 300,
            height: 300,
        };
        let bounds = panel_bounds(
            Placement {
                rail,
                scale: 1.0,
                height: 456.0,
            },
            monitor,
        );
        assert_eq!(
            bounds,
            RECT {
                left: 48,
                top: 0,
                right: 300,
                bottom: 300
            }
        );
    }
}
