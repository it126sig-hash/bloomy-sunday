//! Tauri adapters for the shared Windows WLAN service.

use ethra_core::events::{EventSink, EventSinkError, ShellEvent};
#[allow(unused_imports)]
pub use ethra_core::wifi::{WifiNetwork, WifiNetworkList};
use ethra_win32::wifi::WifiNotificationWatcher;
use std::sync::{Arc, OnceLock};
use tauri::{AppHandle, Emitter};
use windows::core::{HSTRING, PCWSTR};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

static WIFI_WATCHER: OnceLock<Arc<WifiNotificationWatcher>> = OnceLock::new();

struct TauriWifiEventSink(AppHandle);

impl EventSink for TauriWifiEventSink {
    fn emit(&self, event: ShellEvent) -> Result<(), EventSinkError> {
        self.0
            .emit(event.event_name(), event.payload())
            .map_err(|error| EventSinkError::new(error.to_string()))
    }
}

/// Starts the single process-wide watcher. WLAN startup failures are logged,
/// while the rest of application setup continues normally.
pub fn setup_wifi_notifications(app: AppHandle) {
    match WifiNotificationWatcher::start(Arc::new(TauriWifiEventSink(app))) {
        Ok(watcher) => {
            if let Err(watcher) = WIFI_WATCHER.set(Arc::new(watcher)) {
                crate::diagnostics::record("wifi", "notification watcher was already initialized");
                if let Err(error) = watcher.stop() {
                    crate::diagnostics::record(
                        "wifi",
                        &format!("duplicate watcher stop failed: {error}"),
                    );
                }
            }
        }
        Err(error) => crate::diagnostics::record(
            "wifi",
            &format!("notification watcher start failed: {error}"),
        ),
    }
}

fn wifi_watcher() -> Result<Arc<WifiNotificationWatcher>, String> {
    WIFI_WATCHER
        .get()
        .cloned()
        .ok_or_else(|| "Wi-Fi notification watcher is unavailable".to_string())
}

/// Stops WLAN notifications before host taskbar/AppBar teardown. Safe to call
/// from any shutdown path; the watcher itself serializes concurrent stops.
pub fn stop_wifi_notifications() -> Result<(), String> {
    match WIFI_WATCHER.get() {
        Some(watcher) => watcher.stop(),
        None => Ok(()),
    }
}

/// Name of the currently associated network, if any.
pub fn connected_ssid() -> Option<String> {
    ethra_win32::wifi::connected_ssid()
}

/// Local Wi-Fi IPv4 address and first active VPN adapter name.
pub fn get_network_details() -> (Option<String>, Option<String>) {
    ethra_win32::wifi::get_network_details()
}

/// Networks Windows can currently see, from its last scan.
#[tauri::command]
pub async fn wifi_list_networks() -> Result<WifiNetworkList, String> {
    tauri::async_runtime::spawn_blocking(ethra_win32::wifi::list_networks)
        .await
        .map_err(|error| error.to_string())?
}

/// Starts a fresh scan. Results arrive as a `wifi-changed` event.
#[tauri::command]
pub async fn wifi_scan() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(ethra_win32::wifi::scan)
        .await
        .map_err(|error| error.to_string())?
}

/// Connects to a visible network using the process-wide notification watcher.
#[tauri::command]
pub async fn wifi_connect(ssid: String, password: Option<String>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        wifi_watcher()?.connect(&ssid, password.as_deref())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn wifi_disconnect() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(ethra_win32::wifi::disconnect)
        .await
        .map_err(|error| error.to_string())?
}

/// Deletes the saved profile of a visible network, disconnecting from it if
/// it's the current one.
#[tauri::command]
pub async fn wifi_forget(ssid: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || ethra_win32::wifi::forget(&ssid))
        .await
        .map_err(|error| error.to_string())?
}

/// Opens the Windows Settings page the Wi-Fi view hands off to: the Wi-Fi
/// page (work networks, hidden networks) or the location page (scan access).
#[tauri::command]
pub fn wifi_open_settings(page: String) -> Result<(), String> {
    let uri = match page.as_str() {
        "wifi" => "ms-settings:network-wifi",
        "location" => "ms-settings:privacy-location",
        _ => return Err(format!("Unknown settings page: {page}")),
    };
    unsafe {
        ShellExecuteW(
            None,
            &HSTRING::from("open"),
            &HSTRING::from(uri),
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        );
    }
    Ok(())
}
