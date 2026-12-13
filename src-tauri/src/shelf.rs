//! Tauri adapter and main-STA lifecycle for the native Shelf OLE drop targets.

use std::cell::RefCell;
use std::sync::{mpsc, Arc, OnceLock};
use std::thread::{self, ThreadId};
use std::time::Duration;

use ethra_core::events::{EventSink, EventSinkError, ShellEvent};
use ethra_win32::shelf::ShelfDropTargetRegistration;
use tauri::{AppHandle, Emitter, Manager};

thread_local! {
    static DROP_TARGETS: RefCell<Option<ShelfDropTargetRegistration>> = const { RefCell::new(None) };
}

static MAIN_THREAD_ID: OnceLock<ThreadId> = OnceLock::new();
static MAIN_APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
const MAIN_THREAD_DISPATCH_TIMEOUT: Duration = Duration::from_secs(3);

struct TauriShelfEventSink(AppHandle);

impl EventSink for TauriShelfEventSink {
    fn emit(&self, event: ShellEvent) -> Result<(), EventSinkError> {
        self.0
            .emit(event.event_name(), event.payload())
            .map_err(|error| EventSinkError::new(error.to_string()))
    }
}

/// Capture Tauri's setup thread as the owner of the OLE registrations and keep
/// its handle for console-control callbacks that do not receive an AppHandle.
pub fn initialize_main_thread(app: AppHandle) -> Result<(), String> {
    let current = thread::current().id();
    match MAIN_THREAD_ID.get() {
        Some(owner) if *owner != current => {
            return Err("Shelf OLE owner was initialized from a different thread".into());
        }
        Some(_) => {}
        None => MAIN_THREAD_ID
            .set(current)
            .map_err(|_| "Shelf OLE owner thread was initialized concurrently".to_owned())?,
    }
    let _ = MAIN_APP_HANDLE.set(app);
    Ok(())
}

/// Register or replace drop targets on the main WebView and its current
/// descendants. This function must run on the captured OLE STA.
pub fn setup(app: &AppHandle) -> Result<(), String> {
    ensure_main_thread()?;
    let window = app.get_webview_window("main").ok_or_else(|| {
        "main WebView window is unavailable for Shelf drop registration".to_owned()
    })?;
    let hwnd = window
        .hwnd()
        .map_err(|error| format!("get main WebView HWND: {error}"))?;
    let sink: Arc<dyn EventSink> = Arc::new(TauriShelfEventSink(app.clone()));

    DROP_TARGETS.with(|slot| {
        let mut slot = slot
            .try_borrow_mut()
            .map_err(|_| "Shelf drop-target registration is already in progress".to_owned())?;
        if let Some(previous) = slot.as_mut() {
            if let Err(error) = previous.stop() {
                return Err(format!("stop previous Shelf drop targets: {error}"));
            }
        }
        slot.take();

        let registration = ethra_win32::shelf::register_drop_targets(hwnd, sink)?;
        for error in registration.registration_errors() {
            crate::diagnostics::record(
                "shelf",
                &format!("partial drop-target registration: {error}"),
            );
        }
        *slot = Some(registration);
        Ok(())
    })
}

/// Stop owned targets on their OLE STA. Calls from other threads dispatch to
/// the main thread and wait for a bounded time for the result.
pub fn stop_targets(app: &AppHandle) -> Result<(), String> {
    if is_main_thread() {
        return stop_targets_on_main_thread();
    }

    let (sender, receiver) = mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        let _ = sender.send(stop_targets_on_main_thread());
    })
    .map_err(|error| format!("dispatch Shelf drop-target stop to main thread: {error}"))?;

    receiver
        .recv_timeout(MAIN_THREAD_DISPATCH_TIMEOUT)
        .map_err(|error| match error {
            mpsc::RecvTimeoutError::Timeout => {
                "timed out waiting for Shelf drop-target stop on main thread".to_owned()
            }
            mpsc::RecvTimeoutError::Disconnected => {
                "main thread did not report Shelf drop-target stop".to_owned()
            }
        })?
}

/// Stop from a Windows console callback, which has no AppHandle argument.
pub fn stop_targets_from_console() -> Result<(), String> {
    let app = MAIN_APP_HANDLE
        .get()
        .ok_or_else(|| "Shelf AppHandle is not initialized".to_owned())?;
    stop_targets(app)
}

fn stop_targets_on_main_thread() -> Result<(), String> {
    ensure_main_thread()?;
    DROP_TARGETS.with(|slot| {
        let mut slot = slot
            .try_borrow_mut()
            .map_err(|_| "Shelf drop-target stop is already in progress".to_owned())?;
        let Some(mut registration) = slot.take() else {
            return Ok(());
        };
        match registration.stop() {
            Ok(()) => Ok(()),
            Err(error) => {
                *slot = Some(registration);
                Err(error)
            }
        }
    })
}

fn is_main_thread() -> bool {
    MAIN_THREAD_ID
        .get()
        .is_some_and(|owner| *owner == thread::current().id())
}

fn ensure_main_thread() -> Result<(), String> {
    if is_main_thread() {
        Ok(())
    } else {
        Err("Shelf OLE registration must run on the Tauri main STA".into())
    }
}
