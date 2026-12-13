//! Tauri command adapter for the native Bluetooth service.

use ethra_core::events::{EventSink, EventSinkError, ShellEvent};
use ethra_win32::bluetooth::BluetoothService;
use std::sync::{Arc, OnceLock};
use tauri::{AppHandle, Emitter};

pub use ethra_win32::bluetooth::BtDevice;

static BLUETOOTH_SERVICE: OnceLock<Arc<BluetoothService>> = OnceLock::new();

struct TauriBluetoothEventSink(AppHandle);

impl EventSink for TauriBluetoothEventSink {
    fn emit(&self, event: ShellEvent) -> Result<(), EventSinkError> {
        self.0
            .emit(event.event_name(), event.payload())
            .map_err(|error| EventSinkError::new(error.to_string()))
    }
}

/// Installs the process-wide Bluetooth service and starts its paired-device
/// watchers on a blocking worker so application setup stays responsive.
pub fn initialize_bluetooth_service(app: AppHandle) {
    let service = Arc::new(BluetoothService::new(Arc::new(TauriBluetoothEventSink(
        app,
    ))));
    if BLUETOOTH_SERVICE.set(Arc::clone(&service)).is_err() {
        eprintln!("Bluetooth service was already initialized");
        return;
    }

    tauri::async_runtime::spawn(async move {
        match tauri::async_runtime::spawn_blocking(move || service.start()).await {
            Ok(Ok(())) => {}
            Ok(Err(error)) => eprintln!("Failed to start Bluetooth watchers: {error}"),
            Err(error) => eprintln!("Bluetooth watcher startup task failed: {error}"),
        }
    });
}

fn service() -> Result<Arc<BluetoothService>, String> {
    BLUETOOTH_SERVICE
        .get()
        .cloned()
        .ok_or_else(|| "Bluetooth service is not initialized".to_string())
}

/// Stops the process-wide native service before host shutdown cleanup.
/// Calling this before initialization is a no-op; repeated calls are safe.
pub fn stop_bluetooth_service() -> Result<(), String> {
    match BLUETOOTH_SERVICE.get() {
        Some(service) => service.stop(),
        None => Ok(()),
    }
}

#[tauri::command]
pub async fn bluetooth_list_devices() -> Result<Vec<BtDevice>, String> {
    let service = service()?;
    tauri::async_runtime::spawn_blocking(move || service.list_devices())
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn bluetooth_set_connected(id: String, connected: bool) -> Result<(), String> {
    let service = service()?;
    tauri::async_runtime::spawn_blocking(move || service.set_connected(&id, connected))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn bluetooth_discovery(active: bool) -> Result<(), String> {
    let service = service()?;
    tauri::async_runtime::spawn_blocking(move || service.discovery(active))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn bluetooth_pair(id: String) -> Result<(), String> {
    let service = service()?;
    tauri::async_runtime::spawn_blocking(move || service.pair(&id))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn bluetooth_pairing_respond(accept: bool, pin: Option<String>) {
    if let Some(service) = BLUETOOTH_SERVICE.get() {
        service.respond_to_pairing(accept, pin);
    }
}

#[tauri::command]
pub async fn bluetooth_unpair(id: String) -> Result<(), String> {
    let service = service()?;
    tauri::async_runtime::spawn_blocking(move || service.unpair(&id))
        .await
        .map_err(|error| error.to_string())?
}
