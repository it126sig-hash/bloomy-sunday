use crate::alttab::is_alttab_active;
use crate::window::get_monitor_rect;
use ethra_core::alttab::{AltTabEvent, AltTabMode, AltTabOpenPayload, AltTabSource};
use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetMessageW, SetWindowsHookExW, TranslateMessage, HHOOK,
    MSG, MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_MOUSEMOVE,
};

static EDGE_ENABLED: AtomicBool = AtomicBool::new(false);
static EDGE_LEFT: AtomicBool = AtomicBool::new(false);
static EDGE_HOVERED: AtomicBool = AtomicBool::new(false);
static EDGE_ARMED: AtomicBool = AtomicBool::new(false);
static EDGE_ENTER_MS: AtomicI64 = AtomicI64::new(0);

static EDGE_DISPLAY: OnceLock<Mutex<String>> = OnceLock::new();
static MOUSE_CALLBACK: OnceLock<Arc<dyn Fn(AltTabEvent) + Send + Sync>> = OnceLock::new();

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn set_edge_trigger_config(enabled: bool, position: &str, display: &str) {
    EDGE_ENABLED.store(enabled, Ordering::Relaxed);
    EDGE_LEFT.store(position.eq_ignore_ascii_case("left"), Ordering::Relaxed);
    let lock = EDGE_DISPLAY.get_or_init(|| Mutex::new("primary".to_string()));
    if let Ok(mut g) = lock.lock() {
        *g = display.to_string();
    }
}

fn emit_mouse_event(ev: AltTabEvent) {
    if let Some(cb) = MOUSE_CALLBACK.get() {
        cb(ev);
    }
}

unsafe extern "system" fn mouse_hook_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && wparam.0 == WM_MOUSEMOVE as usize && EDGE_ENABLED.load(Ordering::Relaxed) {
        let ms = &*(lparam.0 as *const MSLLHOOKSTRUCT);
        let disp = EDGE_DISPLAY
            .get()
            .and_then(|m| m.lock().ok().map(|s| s.clone()))
            .unwrap_or_else(|| "primary".to_string());
        let rect = get_monitor_rect(Some(&disp));
        let is_left = EDGE_LEFT.load(Ordering::Relaxed);

        let x = ms.pt.x;
        let y = ms.pt.y;
        let in_y_band = y >= rect.y + (rect.height / 5) && y <= rect.y + (rect.height * 4 / 5);
        let near_edge = if is_left {
            x >= rect.x && x <= rect.x + 3
        } else {
            x <= rect.x + rect.width && x >= rect.x + rect.width - 4
        };

        let is_hovered = near_edge && in_y_band && !is_alttab_active();
        let was_hovered = EDGE_HOVERED.swap(is_hovered, Ordering::Relaxed);
        if is_hovered != was_hovered {
            emit_mouse_event(AltTabEvent::EdgeHover(is_hovered));
            if is_hovered {
                EDGE_ENTER_MS.store(now_ms(), Ordering::Relaxed);
                EDGE_ARMED.store(true, Ordering::Relaxed);
            } else {
                EDGE_ARMED.store(false, Ordering::Relaxed);
            }
        } else if is_hovered
            && EDGE_ARMED.load(Ordering::Relaxed)
            && now_ms() - EDGE_ENTER_MS.load(Ordering::Relaxed) >= 140
        {
            EDGE_ARMED.store(false, Ordering::Relaxed);
            emit_mouse_event(AltTabEvent::Open(AltTabOpenPayload {
                direction: 0,
                mode: AltTabMode::All,
                active_hwnd: 0,
                pinned: true,
                source: AltTabSource::Edge,
            }));
        }
    }

    CallNextHookEx(Some(HHOOK::default()), code, wparam, lparam)
}

/// Start the dedicated OS thread running `WH_MOUSE_LL` for Alt+Tab edge trigger.
pub fn start_mouse_hook(on_event: Arc<dyn Fn(AltTabEvent) + Send + Sync>) {
    let _ = MOUSE_CALLBACK.set(on_event);
    std::thread::Builder::new()
        .name("ethra-alttab-mouse-hook".to_string())
        .spawn(|| unsafe {
            let hook = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_hook_proc), None, 0);
            if hook.is_ok() {
                let mut msg = MSG::default();
                while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }
        })
        .ok();
}
