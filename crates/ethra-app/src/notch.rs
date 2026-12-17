use crate::NotchWindow;
use ethra_win32::window::{apply_overlay_styles, get_monitor_rect, hwnd_from_handle};
use slint::winit_030::WinitWindowAccessor;
use slint::{ComponentHandle, ModelRc, PhysicalPosition, Timer, TimerMode, VecModel};
use std::collections::HashMap;
use std::cell::RefCell;
use std::error::Error;
use std::rc::Rc;
use std::time::Duration;
use windows::Win32::System::SystemInformation::GetLocalTime;
use ethra_core::settings::{load_default_raw_settings, update_default_raw_settings, RawSettings};

const MONTHS: [&str; 12] = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September",
    "Oktober", "November", "Desember",
];

const HOLIDAYS: &[(&str, &str)] = &[
    ("2025-01-01", "Tahun Baru 2025 Masehi"),
    ("2025-01-27", "Isra Mikraj Nabi Muhammad SAW"),
    ("2025-01-29", "Tahun Baru Imlek 2576 Kongzili"),
    ("2025-03-29", "Hari Suci Nyepi (Tahun Baru Saka 1947)"),
    ("2025-03-31", "Hari Raya Idul Fitri 1446 H"),
    ("2025-04-01", "Hari Raya Idul Fitri 1446 H"),
    ("2025-04-18", "Wafat Yesus Kristus"),
    ("2025-04-20", "Kebangkitan Yesus Kristus (Paskah)"),
    ("2025-05-01", "Hari Buruh Internasional"),
    ("2025-05-12", "Hari Raya Waisak 2569 BE"),
    ("2025-05-29", "Kenaikan Yesus Kristus"),
    ("2025-06-01", "Hari Lahir Pancasila"),
    ("2025-06-06", "Hari Raya Idul Adha 1446 H"),
    ("2025-06-27", "1 Muharam / Tahun Baru Islam 1447 H"),
    ("2025-08-17", "Proklamasi Kemerdekaan RI"),
    ("2025-09-05", "Maulid Nabi Muhammad SAW"),
    ("2025-12-25", "Hari Raya Natal"),
    ("2026-01-01", "Hari Tahun Baru Masehi"),
    ("2026-01-16", "Isra Mikraj Nabi Muhammad SAW"),
    ("2026-02-16", "Cuti Bersama Tahun Baru Imlek"),
    ("2026-02-17", "Tahun Baru Imlek 2577"),
    ("2026-03-18", "Cuti Bersama Hari Suci Nyepi"),
    ("2026-03-19", "Hari Suci Nyepi (Tahun Baru Saka)"),
    ("2026-03-20", "Cuti Bersama Idul Fitri"),
    ("2026-03-21", "Hari Raya Idul Fitri 1447 H"),
    ("2026-03-22", "Hari Raya Idul Fitri 1447 H"),
    ("2026-03-23", "Cuti Bersama Idul Fitri"),
    ("2026-03-24", "Cuti Bersama Idul Fitri"),
    ("2026-04-03", "Wafat Isa Almasih"),
    ("2026-04-05", "Hari Paskah"),
    ("2026-05-01", "Hari Buruh Internasional"),
    ("2026-05-14", "Kenaikan Isa Almasih"),
    ("2026-05-15", "Cuti Bersama Kenaikan Isa Almasih"),
    ("2026-05-27", "Hari Raya Idul Adha 1447 H"),
    ("2026-05-28", "Cuti Bersama Idul Adha"),
    ("2026-05-31", "Hari Raya Waisak 2570 BE"),
    ("2026-06-01", "Hari Lahir Pancasila"),
    ("2026-06-16", "Tahun Baru Hijriah / 1 Muharram"),
    ("2026-08-17", "Hari Kemerdekaan RI"),
    ("2026-08-25", "Maulid Nabi Muhammad SAW"),
    ("2026-12-24", "Cuti Bersama Natal"),
    ("2026-12-25", "Hari Raya Natal"),
    ("2027-01-01", "Hari Tahun Baru Masehi"),
    ("2027-01-05", "Isra Mikraj Nabi Muhammad SAW"),
    ("2027-02-05", "Cuti Bersama Tahun Baru Imlek"),
    ("2027-02-06", "Tahun Baru Imlek"),
    ("2027-03-08", "Hari Suci Nyepi"),
    ("2027-03-09", "Cuti Bersama Idul Fitri"),
    ("2027-03-10", "Hari Raya Idul Fitri"),
    ("2027-03-11", "Hari Raya Idul Fitri"),
    ("2027-03-12", "Cuti Bersama Idul Fitri"),
    ("2027-03-15", "Cuti Bersama Idul Fitri"),
    ("2027-03-26", "Wafat Isa Almasih"),
    ("2027-05-01", "Hari Buruh Internasional"),
    ("2027-05-06", "Kenaikan Isa Almasih"),
    ("2027-05-18", "Hari Raya Idul Adha"),
    ("2027-05-19", "Cuti Bersama Waisak"),
    ("2027-05-20", "Hari Raya Waisak"),
    ("2027-06-01", "Hari Lahir Pancasila"),
    ("2027-06-06", "Tahun Baru Islam / 1 Muharam"),
    ("2027-08-15", "Maulid Nabi Muhammad SAW"),
    ("2027-08-17", "Hari Kemerdekaan RI"),
    ("2027-12-24", "Cuti Bersama Natal"),
    ("2027-12-25", "Hari Raya Natal"),
];

fn is_leap_year(year: i32) -> bool {
    year % 4 == 0 && (year % 100 != 0 || year % 400 == 0)
}

fn days_in_month(year: i32, month: u32) -> u32 {
    match month {
        2 if is_leap_year(year) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

fn monday_first_offset(year: i32, month: u32) -> u32 {
    let mut y = year;
    let m = month as i32;
    y -= i32::from(m <= 2);
    let era = y.div_euclid(400);
    let year_of_era = y - era * 400;
    let adjusted_month = m + if m > 2 { -3 } else { 9 };
    let day_of_year = (153 * adjusted_month + 2) / 5;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    let days_since_epoch = era * 146_097 + day_of_era - 719_468;
    (days_since_epoch + 3).rem_euclid(7) as u32
}

fn month_grid(year: i32, month: u32) -> Vec<i32> {
    let mut days = vec![0; 42];
    let offset = monday_first_offset(year, month) as usize;
    for day in 1..=days_in_month(year, month) {
        days[offset + day as usize - 1] = day as i32;
    }
    days
}

fn holiday(year: i32, month: u32, day: i32) -> &'static str {
    let date = format!("{year}-{month:02}-{day:02}");
    HOLIDAYS
        .iter()
        .find_map(|(key, name)| (*key == date).then_some(*name))
        .unwrap_or("")
}

fn month_label(year: i32, month: u32) -> String {
    format!("{} {year}", MONTHS[(month - 1) as usize])
}

fn set_calendar(window: &NotchWindow, year: i32, month: u32, day: i32) {
    window.set_calendar_days(ModelRc::from(Rc::new(VecModel::from(month_grid(year, month)))));
    window.set_calendar_month_label(month_label(year, month).into());
    window.set_calendar_date_label(format!("{day} {} {year}", MONTHS[(month - 1) as usize]).into());
    window.set_calendar_selected_day(day);
    window.set_calendar_holiday_label(holiday(year, month, day).into());
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct CalendarDate {
    year: i32,
    month: u32,
    day: i32,
}

impl CalendarDate {
    fn shift_month(&mut self, delta: i32) {
        let absolute_month = self.year * 12 + self.month as i32 - 1 + delta;
        self.year = absolute_month.div_euclid(12);
        self.month = absolute_month.rem_euclid(12) as u32 + 1;
        self.day = self.day.min(days_in_month(self.year, self.month) as i32);
    }

    fn select_day(&mut self, day: i32) {
        if (1..=days_in_month(self.year, self.month) as i32).contains(&day) {
            self.day = day;
        }
    }
}

const DEFAULT_TAB_KEY: &str = "bloom-notch-default-tab";
const LAST_TAB_KEY: &str = "bloom-notch-last-tab";
const REMEMBER_TAB_KEY: &str = "bloom-notch-remember-tab";
const TIME_FORMAT_KEY: &str = "bloom-time-format-24h";

fn default_tab_from_setting(value: Option<&str>) -> i32 {
    match value.and_then(|value| value.parse::<i32>().ok()) {
        Some(0) => 0,
        Some(1) => 2,
        Some(2) => 4,
        _ => 0,
    }
}

fn initial_tab(settings: &RawSettings) -> i32 {
    let remember = settings
        .get(REMEMBER_TAB_KEY)
        .map(|value| !value.eq_ignore_ascii_case("false"))
        .unwrap_or(true);
    if remember {
        if let Some(tab) = settings
            .get(LAST_TAB_KEY)
            .and_then(|value| value.parse::<i32>().ok())
            .filter(|tab| (0..=4).contains(tab))
        {
            return tab;
        }
    }
    default_tab_from_setting(settings.get(DEFAULT_TAB_KEY).map(String::as_str))
}

fn format_clock(is_24_hour: bool) -> String {
    let local_time = unsafe { GetLocalTime() };
    let hour = u32::from(local_time.wHour);
    let minute = u32::from(local_time.wMinute);
    if is_24_hour {
        format!("{hour:02}:{minute:02}")
    } else {
        format!("{}:{minute:02} {}", (hour % 12).max(1), if hour < 12 { "AM" } else { "PM" })
    }
}

fn persist_last_tab(tab: i32) {
    if let Err(error) = update_default_raw_settings(|settings| {
        settings.insert(LAST_TAB_KEY.into(), tab.to_string());
    }) {
        eprintln!("Could not save notch tab: {error}");
    }
}

pub fn run() -> Result<(), Box<dyn Error>> {
    let window = NotchWindow::new()?;
    let settings = load_default_raw_settings().unwrap_or_else(|error| {
        eprintln!("Could not load notch settings: {error}");
        HashMap::new()
    });
    let time_is_24_hour = settings
        .get(TIME_FORMAT_KEY)
        .is_some_and(|value| value.eq_ignore_ascii_case("true"));
    window.set_selected_tab(initial_tab(&settings));
    let (year, month, day) = current_local_date();
    let calendar_date = Rc::new(RefCell::new(CalendarDate { year, month, day }));
    set_calendar(&window, year, month, day);
    let bounds = get_monitor_rect(None);
    let width = window.window().size().width as i32;
    window.window().set_position(PhysicalPosition::new(
        bounds.x + (bounds.width - width) / 2,
        bounds.y,
    ));

    window.window().with_winit_window(|native_window| {
        use slint::winit_030::winit::platform::windows::WindowExtWindows;
        native_window.set_skip_taskbar(true);
    });

    window.show()?;
    if let Some(hwnd) = hwnd_from_handle(&window.window().window_handle()) {
        apply_overlay_styles(hwnd);
    }

    window.on_toggle_expanded({
        let weak = window.as_weak();
        move || {
            if let Some(window) = weak.upgrade() {
                let height = if window.get_expanded() { 380 } else { 76 };
                window.window().set_size(slint::PhysicalSize::new(720, height));
            }
        }
    });

    window.on_select_tab(|tab| persist_last_tab(tab));

    window.on_previous_month({
        let weak = window.as_weak();
        let calendar_date = Rc::clone(&calendar_date);
        move || {
            if let Some(window) = weak.upgrade() {
                let date = {
                    let mut date = calendar_date.borrow_mut();
                    date.shift_month(-1);
                    *date
                };
                set_calendar(&window, date.year, date.month, date.day);
            }
        }
    });

    window.on_next_month({
        let weak = window.as_weak();
        let calendar_date = Rc::clone(&calendar_date);
        move || {
            if let Some(window) = weak.upgrade() {
                let date = {
                    let mut date = calendar_date.borrow_mut();
                    date.shift_month(1);
                    *date
                };
                set_calendar(&window, date.year, date.month, date.day);
            }
        }
    });

    window.on_select_calendar_day({
        let weak = window.as_weak();
        let calendar_date = Rc::clone(&calendar_date);
        move |selected_day| {
            if let Some(window) = weak.upgrade() {
                let date = {
                    let mut date = calendar_date.borrow_mut();
                    date.select_day(selected_day);
                    *date
                };
                set_calendar(&window, date.year, date.month, date.day);
            }
        }
    });

    window.set_calendar_clock_label(format_clock(time_is_24_hour).into());
    let clock = Timer::default();
    let weak = window.as_weak();
    clock.start(TimerMode::Repeated, Duration::from_secs(1), move || {
        if let Some(window) = weak.upgrade() {
            window.set_calendar_clock_label(format_clock(time_is_24_hour).into());
        }
    });

    slint::run_event_loop()?;
    Ok(())
}

fn current_local_date() -> (i32, u32, i32) {
    let local_time = unsafe { GetLocalTime() };
    (
        i32::from(local_time.wYear),
        u32::from(local_time.wMonth),
        i32::from(local_time.wDay),
    )
}

#[cfg(test)]
mod calendar_tests {
    use super::*;

    #[test]
    fn february_obeys_gregorian_leap_year_rules() {
        assert_eq!(days_in_month(2024, 2), 29);
        assert_eq!(days_in_month(1900, 2), 28);
        assert_eq!(days_in_month(2000, 2), 29);
    }

    #[test]
    fn month_grid_starts_on_monday_and_has_six_rows() {
        let days = month_grid(2026, 12);
        assert_eq!(days.len(), 42);
        assert_eq!(days[0], 0);
        assert_eq!(days[1], 1);
        assert_eq!(days[31], 31);
    }

    #[test]
    fn month_navigation_and_selection_share_calendar_state() {
        let mut date = CalendarDate {
            year: 2026,
            month: 12,
            day: 12,
        };

        date.select_day(25);
        date.shift_month(-1);
        assert_eq!(date, CalendarDate { year: 2026, month: 11, day: 25 });
        date.shift_month(1);
        assert_eq!(date, CalendarDate { year: 2026, month: 12, day: 25 });
    }

    #[test]
    fn month_navigation_clamps_day_and_crosses_year_boundaries() {
        let mut date = CalendarDate {
            year: 2026,
            month: 1,
            day: 31,
        };

        date.shift_month(-1);
        assert_eq!(date, CalendarDate { year: 2025, month: 12, day: 31 });
        date.shift_month(1);
        assert_eq!(date, CalendarDate { year: 2026, month: 1, day: 31 });
    }

    #[test]
    fn baseline_holidays_are_available_for_indonesian_calendar() {
        assert_eq!(holiday(2026, 12, 25), "Hari Raya Natal");
        assert_eq!(holiday(2026, 12, 1), "");
    }

    #[test]
    fn default_tabs_map_dashboard_media_and_shelf_to_legacy_indices() {
        assert_eq!(default_tab_from_setting(Some("0")), 0);
        assert_eq!(default_tab_from_setting(Some("1")), 2);
        assert_eq!(default_tab_from_setting(Some("2")), 4);
        assert_eq!(default_tab_from_setting(Some("invalid")), 0);
    }

    #[test]
    fn remembered_tab_takes_precedence_and_can_be_disabled() {
        let settings = RawSettings::from([
            (REMEMBER_TAB_KEY.into(), "true".into()),
            (DEFAULT_TAB_KEY.into(), "1".into()),
            (LAST_TAB_KEY.into(), "3".into()),
        ]);
        assert_eq!(initial_tab(&settings), 3);

        let settings = RawSettings::from([
            (REMEMBER_TAB_KEY.into(), "false".into()),
            (DEFAULT_TAB_KEY.into(), "1".into()),
            (LAST_TAB_KEY.into(), "3".into()),
        ]);
        assert_eq!(initial_tab(&settings), 2);
    }
}
