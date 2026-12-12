use crate::models::rgba_to_slint_image;
use crate::{AltTabRow, OverlayWindow};
use ethra_core::alttab::{
    compute_initial_index, wrap_index, AltTabEvent, AltTabMode, AltTabOpenPayload, AltTabSource,
    AltTabWindowInfo,
};
use ethra_win32::alttab::{
    get_alttab_windows, set_alttab_active, set_alttab_hook_config, start_keyboard_hook,
    switch_to_window,
};
use ethra_win32::icon::get_window_icon_rgba;
use ethra_win32::window::{hwnd_from_handle, set_click_through};
use slint::{ComponentHandle, Image, ModelRc, SharedString, VecModel, Weak};
use std::cell::RefCell;
use std::rc::Rc;
use std::sync::Arc;

#[derive(Default)]
struct AltTabUiState {
    windows: Vec<AltTabWindowInfo>,
    selected_index: usize,
    is_open: bool,
}

pub fn init_alttab_bridge(ui: &OverlayWindow) {
    let state = Rc::new(RefCell::new(AltTabUiState::default()));

    // Wire UI callbacks
    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_select_row(move |idx| {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            let target_hwnd = {
                let st = state_ref.borrow();
                st.windows.get(idx as usize).map(|w| w.hwnd)
            };
            if let Some(hwnd) = target_hwnd {
                switch_to_window(hwnd);
            }
            close_panel(&ui, &state_ref);
        });
    }

    {
        let ui_weak = ui.as_weak();
        let state_ref = Rc::clone(&state);
        ui.on_alttab_hover_row(move |idx| {
            let Some(ui) = ui_weak.upgrade() else {
                return;
            };
            let mut st = state_ref.borrow_mut();
            let i = idx as usize;
            if i < st.windows.len() {
                st.selected_index = i;
                ui.set_alttab_selected_index(idx);
            }
        });
    }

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

    // Start WH_KEYBOARD_LL hook and marshal events onto the Slint UI thread
    set_alttab_hook_config(true, true);
    let ui_weak_hook: Weak<OverlayWindow> = ui.as_weak();
    UI_STATE.with(|cell| {
        *cell.borrow_mut() = Some(state);
    });

    start_keyboard_hook(Arc::new(move |event| {
        let weak = ui_weak_hook.clone();
        let _ = slint::invoke_from_event_loop(move || {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            UI_STATE.with(|cell| {
                if let Some(state_ref) = cell.borrow().as_ref() {
                    handle_alttab_event(&ui, state_ref, event);
                }
            });
        });
    }));
}

thread_local! {
    static UI_STATE: RefCell<Option<Rc<RefCell<AltTabUiState>>>> = const { RefCell::new(None) };
}

fn handle_alttab_event(
    ui: &OverlayWindow,
    state_ref: &Rc<RefCell<AltTabUiState>>,
    event: AltTabEvent,
) {
    match event {
        AltTabEvent::Open(payload) => open_panel(ui, state_ref, payload),
        AltTabEvent::Cycle(dir) => {
            let mut st = state_ref.borrow_mut();
            if st.windows.is_empty() {
                return;
            }
            let next = wrap_index(st.selected_index, dir, st.windows.len());
            st.selected_index = next;
            ui.set_alttab_selected_index(next as i32);
        }
        AltTabEvent::Confirm => {
            let target_hwnd = {
                let st = state_ref.borrow();
                st.windows.get(st.selected_index).map(|w| w.hwnd)
            };
            if let Some(hwnd) = target_hwnd {
                switch_to_window(hwnd);
            }
            close_panel(ui, state_ref);
        }
        AltTabEvent::Close => {
            close_panel(ui, state_ref);
        }
        AltTabEvent::EdgeHover(_) => {}
    }
}

fn open_panel(
    ui: &OverlayWindow,
    state_ref: &Rc<RefCell<AltTabUiState>>,
    payload: AltTabOpenPayload,
) {
    let full_list = get_alttab_windows();
    let mut list = full_list;

    if payload.mode == AltTabMode::SameApp && payload.active_hwnd != 0 {
        if let Some(active_win) = list.iter().find(|w| w.hwnd == payload.active_hwnd).cloned() {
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
        ui.set_alttab_empty_message(SharedString::from("No windows found"));
    }

    let zero_start = payload.source == AltTabSource::Edge || payload.direction == 0;
    let initial_idx = compute_initial_index(list.len(), payload.direction, zero_start);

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

    {
        let mut st = state_ref.borrow_mut();
        st.windows = list;
        st.selected_index = initial_idx;
        st.is_open = true;
    }

    let model = Rc::new(VecModel::from(rows));
    ui.set_alttab_rows(ModelRc::from(model));
    ui.set_alttab_selected_index(initial_idx as i32);
    ui.set_alttab_open(true);

    if let Some(hwnd) = hwnd_from_handle(&ui.window().window_handle()) {
        set_click_through(hwnd, false);
    }
}

fn close_panel(ui: &OverlayWindow, state_ref: &Rc<RefCell<AltTabUiState>>) {
    {
        let mut st = state_ref.borrow_mut();
        st.is_open = false;
    }
    set_alttab_active(false, false);
    ui.set_alttab_open(false);
    if let Some(hwnd) = hwnd_from_handle(&ui.window().window_handle()) {
        set_click_through(hwnd, true);
    }
}
