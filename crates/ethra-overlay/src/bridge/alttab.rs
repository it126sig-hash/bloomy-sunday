use crate::bridge::{sync_overlay_click_through, sync_overlay_window_bounds};
use crate::models::rgba_to_slint_image;
use crate::{AltTabRow, EthraTheme, OverlayWindow};
use ethra_core::alttab::{
    compute_initial_index, filter_windows, wrap_index, AltTabEvent, AltTabMode, AltTabOpenPayload,
    AltTabSource, AltTabWindowInfo,
};
use ethra_core::events::{EventSink, EventSinkError, ShellEvent};
use ethra_core::settings::EthraSettings;
use ethra_win32::alttab::{
    close_window, get_alttab_windows, launch_new_instance, set_alttab_active,
    set_alttab_hook_config, start_keyboard_hook, switch_to_window, HookThreadError,
    HookThreadHandle,
};
use ethra_win32::icon::get_window_icon_rgba;
use ethra_win32::mouse::{set_edge_trigger_config, start_mouse_hook};
use ethra_win32::peek::{peek_window, unpeek_window};
use ethra_win32::window::{hwnd_from_handle, re_assert_topmost};
use slint::{ComponentHandle, Image, ModelRc, SharedString, Timer, TimerMode, VecModel, Weak};
use std::cell::RefCell;
use std::rc::Rc;
use std::sync::Arc;
use std::time::Duration;

type AltTabUiDispatcher = Arc<dyn Fn(AltTabEvent) -> Result<(), String> + Send + Sync>;

pub struct AltTabHookSet {
    keyboard: HookThreadHandle,
    mouse: HookThreadHandle,
}

impl AltTabHookSet {
    pub fn shutdown(&mut self) -> Result<(), HookThreadError> {
        let keyboard_result = self.keyboard.shutdown();
        let mouse_result = self.mouse.shutdown();
        match (keyboard_result, mouse_result) {
            (Ok(()), Ok(())) => Ok(()),
            (Err(error), Ok(())) | (Ok(()), Err(error)) => Err(error),
            (Err(keyboard_error), Err(mouse_error)) => Err(HookThreadError::new(format!(
                "keyboard hook: {keyboard_error}; mouse hook: {mouse_error}"
            ))),
        }
    }
}

struct AltTabUiEventSink {
    dispatcher: AltTabUiDispatcher,
}

impl EventSink for AltTabUiEventSink {
    fn emit(&self, event: ShellEvent) -> Result<(), EventSinkError> {
        let event = AltTabEvent::try_from(event).map_err(EventSinkError::new)?;
        (self.dispatcher)(event).map_err(EventSinkError::new)
    }
}

#[derive(Default)]
struct AltTabUiState {
    all_windows: Vec<AltTabWindowInfo>,
    filtered_windows: Vec<AltTabWindowInfo>,
    selected_index: usize,
    context_index: Option<usize>,
    is_open: bool,
    is_pinned: bool,
    current_peek_hwnd: Option<isize>,
    peek_timer: Option<Timer>,
    topmost_timer: Option<Timer>,
}

thread_local! {
    static UI_STATE: RefCell<Option<Rc<RefCell<AltTabUiState>>>> = const { RefCell::new(None) };
}

pub fn apply_settings_to_ui(ui: &OverlayWindow, settings: &EthraSettings) {
    let theme = ui.global::<EthraTheme>();
    theme.set_dark_mode(settings.dark_mode);
    theme.set_scale(settings.scale);

    ui.set_alttab_position(SharedString::from(settings.alttab_position.as_str()));
    ui.set_alttab_edge_trigger_enabled(settings.alttab_edge_trigger);

    set_alttab_hook_config(settings.alttab_enabled, settings.alttab_confirm_on_release);
    set_edge_trigger_config(
        settings.alttab_edge_trigger,
        &settings.alttab_position,
        &settings.overlay_display,
    );

    sync_overlay_window_bounds(ui, Some(&settings.overlay_display));
}

pub fn init_alttab_bridge(
    ui: &OverlayWindow,
    initial_settings: &EthraSettings,
) -> Result<AltTabHookSet, HookThreadError> {
    let state = Rc::new(RefCell::new(AltTabUiState::default()));
    UI_STATE.with(|cell| {
        *cell.borrow_mut() = Some(Rc::clone(&state));
    });

    apply_settings_to_ui(ui, initial_settings);

    // Select row (click)
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_select_row(move |idx| {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            confirm_at_index(&ui, &state_ref, Some(idx as usize));
        });
    }

    // Hover row
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_hover_row(move |idx| {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            let target_hwnd = {
                let mut st = state_ref.borrow_mut();
                let i = idx as usize;
                if i < st.filtered_windows.len() {
                    st.selected_index = i;
                    ui.set_alttab_selected_index(idx);
                    Some(st.filtered_windows[i].hwnd)
                } else {
                    None
                }
            };
            if let Some(hwnd) = target_hwnd {
                schedule_peek(&ui, &state_ref, hwnd);
            }
        });
    }

    // Close
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_close(move || {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            close_panel(&ui, &state_ref);
        });
    }

    // Search changed
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_search_changed(move |query| {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            let filtered = {
                let mut st = state_ref.borrow_mut();
                let filtered = filter_windows(&st.all_windows, query.as_str());
                st.filtered_windows = filtered.clone();
                st.selected_index = 0;
                filtered
            };
            rebuild_rows(&ui, &filtered);
            ui.set_alttab_selected_index(0);
        });
    }

    // Keyboard Up/Down inside FocusScope
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_navigate_delta(move |delta| {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            cycle_selection(&ui, &state_ref, delta, true);
        });
    }

    // Enter inside FocusScope / Search
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_confirm_current(move || {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            confirm_at_index(&ui, &state_ref, None);
        });
    }

    // Context menu open
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_open_context_menu(move |idx, mx, my| {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            let target_hwnd = {
                let mut st = state_ref.borrow_mut();
                let i = idx as usize;
                if i < st.filtered_windows.len() {
                    st.selected_index = i;
                    st.context_index = Some(i);
                    ui.set_alttab_selected_index(idx);
                    Some(st.filtered_windows[i].hwnd)
                } else {
                    None
                }
            };
            if let Some(hwnd) = target_hwnd {
                schedule_peek(&ui, &state_ref, hwnd);
                ui.set_alttab_context_menu_x(mx);
                ui.set_alttab_context_menu_y(my);
                ui.set_alttab_context_menu_open(true);
            }
        });
    }

    // Context menu dismiss
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_dismiss_context_menu(move || {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            state_ref.borrow_mut().context_index = None;
            ui.set_alttab_context_menu_open(false);
        });
    }

    // Context menu: Run another instance
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_context_new_instance(move || {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            let path = {
                let st = state_ref.borrow();
                st.context_index
                    .and_then(|i| st.filtered_windows.get(i))
                    .map(|w| w.path.clone())
            };
            close_panel(&ui, &state_ref);
            if let Some(p) = path {
                launch_new_instance(&p);
            }
        });
    }

    // Context menu: Close window
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_context_close_window(move || {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            let target_hwnd = {
                let st = state_ref.borrow();
                st.context_index
                    .and_then(|i| st.filtered_windows.get(i))
                    .map(|w| w.hwnd)
            };
            ui.set_alttab_context_menu_open(false);
            cancel_peek(&ui, &state_ref);
            if let Some(hwnd) = target_hwnd {
                close_window(hwnd);
                let remaining = {
                    let mut st = state_ref.borrow_mut();
                    st.all_windows.retain(|w| w.hwnd != hwnd);
                    st.filtered_windows.retain(|w| w.hwnd != hwnd);
                    st.context_index = None;
                    if st.selected_index >= st.filtered_windows.len() && !st.filtered_windows.is_empty()
                    {
                        st.selected_index = st.filtered_windows.len() - 1;
                    }
                    st.filtered_windows.clone()
                };
                if remaining.is_empty() {
                    close_panel(&ui, &state_ref);
                } else {
                    rebuild_rows(&ui, &remaining);
                    let idx = state_ref.borrow().selected_index as i32;
                    ui.set_alttab_selected_index(idx);
                }
            }
        });
    }

    // Start WH_KEYBOARD_LL and WH_MOUSE_LL hooks
    let dispatcher = make_ui_dispatcher(ui.as_weak());
    let event_sink: Arc<dyn EventSink> = Arc::new(AltTabUiEventSink { dispatcher });
    let keyboard = start_keyboard_hook(Arc::clone(&event_sink))?;
    let mouse = match start_mouse_hook(event_sink) {
        Ok(mouse) => mouse,
        Err(mouse_error) => {
            let mut keyboard = keyboard;
            return match keyboard.shutdown() {
                Ok(()) => Err(mouse_error),
                Err(shutdown_error) => Err(HookThreadError::new(format!(
                    "{mouse_error}; failed to stop keyboard hook after mouse startup failure: {shutdown_error}"
                ))),
            };
        }
    };
    Ok(AltTabHookSet { keyboard, mouse })
}

fn make_ui_dispatcher(weak: Weak<OverlayWindow>) -> AltTabUiDispatcher {
    Arc::new(move |event| {
        let w = weak.clone();
        slint::invoke_from_event_loop(move || {
            let Some(ui) = w.upgrade() else {
                return;
            };
            UI_STATE.with(|cell| {
                if let Some(state_ref) = cell.borrow().as_ref() {
                    handle_alttab_event(&ui, state_ref, event);
                }
            });
        })
        .map_err(|error| error.to_string())
    })
}

fn handle_alttab_event(
    ui: &OverlayWindow,
    state_ref: &Rc<RefCell<AltTabUiState>>,
    event: AltTabEvent,
) {
    match event {
        AltTabEvent::Open(payload) => open_panel(ui, state_ref, payload),
        AltTabEvent::Cycle(dir) => cycle_selection(ui, state_ref, dir, false),
        AltTabEvent::Confirm => {
            let is_pinned = state_ref.borrow().is_pinned;
            if !is_pinned {
                confirm_at_index(ui, state_ref, None);
            }
        }
        AltTabEvent::Close => close_panel(ui, state_ref),
        AltTabEvent::EdgeHover(hovered) => {
            ui.set_alttab_edge_hovered(hovered);
        }
    }
}

fn cycle_selection(
    ui: &OverlayWindow,
    state_ref: &Rc<RefCell<AltTabUiState>>,
    dir: i32,
    peek: bool,
) {
    let target_hwnd = {
        let mut st = state_ref.borrow_mut();
        if st.filtered_windows.is_empty() {
            return;
        }
        let next = wrap_index(st.selected_index, dir, st.filtered_windows.len());
        st.selected_index = next;
        ui.set_alttab_selected_index(next as i32);
        Some(st.filtered_windows[next].hwnd)
    };
    if let (true, Some(hwnd)) = (peek, target_hwnd) {
        schedule_peek(ui, state_ref, hwnd);
    }
}

fn confirm_at_index(
    ui: &OverlayWindow,
    state_ref: &Rc<RefCell<AltTabUiState>>,
    explicit_idx: Option<usize>,
) {
    cancel_peek(ui, state_ref);
    let target_hwnd = {
        let st = state_ref.borrow();
        let idx = explicit_idx.unwrap_or(st.selected_index);
        st.filtered_windows.get(idx).map(|w| w.hwnd)
    };
    if let Some(hwnd) = target_hwnd {
        switch_to_window(hwnd);
    }
    close_panel(ui, state_ref);
}

fn open_panel(
    ui: &OverlayWindow,
    state_ref: &Rc<RefCell<AltTabUiState>>,
    payload: AltTabOpenPayload,
) {
    let mut list = get_alttab_windows();

    if payload.mode == AltTabMode::SameApp && payload.active_hwnd != 0 {
        if let Some(active_win) = list.iter().find(|w| w.hwnd == payload.active_hwnd).cloned() {
            ui.set_alttab_search_placeholder(SharedString::from(format!(
                "Search in {}...",
                active_win.app_name
            )));
            ui.set_alttab_empty_message(SharedString::from(format!(
                "No other windows found for {}",
                active_win.app_name
            )));
            list.retain(|w| {
                (!active_win.path.is_empty() && w.path == active_win.path)
                    || w.app_name == active_win.app_name
            });
        }
    } else {
        ui.set_alttab_search_placeholder(SharedString::from("Search windows..."));
        ui.set_alttab_empty_message(SharedString::from("No windows found"));
    }

    let zero_start = payload.source == AltTabSource::Edge || payload.direction == 0;
    let initial_idx = compute_initial_index(list.len(), payload.direction, zero_start);

    {
        let mut st = state_ref.borrow_mut();
        st.all_windows = list.clone();
        st.filtered_windows = list.clone();
        st.selected_index = initial_idx;
        st.context_index = None;
        st.is_open = true;
        st.is_pinned = payload.pinned;
    }

    set_alttab_active(true, payload.pinned);
    rebuild_rows(ui, &list);
    ui.set_alttab_search_query(SharedString::default());
    ui.set_alttab_context_menu_open(false);
    ui.set_alttab_pinned(payload.pinned);
    ui.set_alttab_selected_index(initial_idx as i32);
    ui.set_alttab_open(true);
    sync_overlay_click_through(ui);
    keep_topmost_while_open(ui, state_ref);

    if payload.pinned {
        ui.invoke_focus_alttab_search();
    }
}

fn close_panel(ui: &OverlayWindow, state_ref: &Rc<RefCell<AltTabUiState>>) {
    cancel_peek(ui, state_ref);
    {
        let mut st = state_ref.borrow_mut();
        st.topmost_timer = None;
        st.is_open = false;
        st.is_pinned = false;
        st.context_index = None;
    }
    set_alttab_active(false, false);
    ui.set_alttab_context_menu_open(false);
    ui.set_alttab_search_query(SharedString::default());
    ui.set_alttab_open(false);
    sync_overlay_click_through(ui);
}

fn rebuild_rows(ui: &OverlayWindow, list: &[AltTabWindowInfo]) {
    let rows: Vec<AltTabRow> = list
        .iter()
        .map(|w| {
            let icon_data = get_window_icon_rgba(w.hwnd, &w.path);
            let (icon, has_icon) = match icon_data {
                Some(ref rgba) => (rgba_to_slint_image(rgba), true),
                None => (Image::default(), false),
            };
            let initial = w
                .app_name
                .chars()
                .next()
                .map(|c| c.to_uppercase().to_string())
                .unwrap_or_else(|| "?".to_string());
            AltTabRow {
                title: SharedString::from(w.title.as_str()),
                app_name: SharedString::from(w.app_name.as_str()),
                initial: SharedString::from(initial),
                count: w.count as i32,
                icon,
                has_icon,
            }
        })
        .collect();
    ui.set_alttab_rows(ModelRc::from(Rc::new(VecModel::from(rows))));
}

fn schedule_peek(ui: &OverlayWindow, state_ref: &Rc<RefCell<AltTabUiState>>, target_hwnd: isize) {
    let overlay_hwnd = hwnd_from_handle(&ui.window().window_handle())
        .map(|h| h.0 as isize)
        .unwrap_or(0);
    let timer = Timer::default();
    let state_weak = Rc::clone(state_ref);
    timer.start(
        TimerMode::SingleShot,
        Duration::from_millis(60),
        move || {
            let mut st = state_weak.borrow_mut();
            if !st.is_open || st.current_peek_hwnd == Some(target_hwnd) {
                return;
            }
            st.current_peek_hwnd = Some(target_hwnd);
            peek_window(target_hwnd, overlay_hwnd);
        },
    );
    state_ref.borrow_mut().peek_timer = Some(timer);
}

/// Other windows can take the topmost slot when they gain focus; keep the drawer above them.
fn keep_topmost_while_open(ui: &OverlayWindow, state_ref: &Rc<RefCell<AltTabUiState>>) {
    let weak = ui.as_weak();
    let timer = Timer::default();
    timer.start(TimerMode::Repeated, Duration::from_millis(150), move || {
        if let Some(ui) = weak.upgrade() {
            if let Some(hwnd) = hwnd_from_handle(&ui.window().window_handle()) {
                re_assert_topmost(hwnd);
            }
        }
    });
    state_ref.borrow_mut().topmost_timer = Some(timer);
}

fn cancel_peek(ui: &OverlayWindow, state_ref: &Rc<RefCell<AltTabUiState>>) {
    let was_peeking = {
        let mut st = state_ref.borrow_mut();
        st.peek_timer = None;
        st.current_peek_hwnd.take().is_some()
    };
    if was_peeking {
        let overlay_hwnd = hwnd_from_handle(&ui.window().window_handle())
            .map(|h| h.0 as isize)
            .unwrap_or(0);
        unpeek_window(overlay_hwnd);
    }
}
