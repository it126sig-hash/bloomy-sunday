pub use ethra_core::events::WindowsNotificationPayload as WindowsNotification;
use ethra_core::events::{EventSink, EventSinkError, ShellEvent};
use ethra_win32::notifications::{NotificationAccessStatus, WindowsNotificationService};
use std::sync::{Arc, OnceLock};
use tauri::{AppHandle, Emitter};

struct TauriNotificationEventSink(AppHandle);

impl EventSink for TauriNotificationEventSink {
    fn emit(&self, event: ShellEvent) -> Result<(), EventSinkError> {
        self.0
            .emit(event.event_name(), event.payload())
            .map_err(|error| EventSinkError::new(error.to_string()))
    }
}

static SERVICE: OnceLock<Arc<WindowsNotificationService>> = OnceLock::new();

/// Set up the process-wide Windows notification service before webviews can
/// invoke its Tauri commands.
pub fn initialize(app: AppHandle) {
    SERVICE.get_or_init(|| {
        Arc::new(WindowsNotificationService::new(Arc::new(
            TauriNotificationEventSink(app),
        )))
    });
}

fn service() -> Result<Arc<WindowsNotificationService>, String> {
    SERVICE
        .get()
        .cloned()
        .ok_or_else(|| "Windows notification service is not initialized".to_string())
}

/// Stop is safe before setup and idempotent after the service is initialized.
pub fn stop_listener() -> Result<(), String> {
    match SERVICE.get() {
        Some(service) => service.stop_listener(),
        None => Ok(()),
    }
}

#[tauri::command]
pub fn windows_notification_access_status() -> String {
    service()
        .and_then(|service| service.access_status())
        .map(NotificationAccessStatus::as_str)
        .unwrap_or("unavailable")
        .to_string()
}

#[tauri::command]
pub async fn request_windows_notification_access(app: AppHandle) -> Result<String, String> {
    let service = service()?;
    let ui_service = Arc::clone(&service);
    let (sender, receiver) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let request = ui_service.begin_access_request();
        let _ = sender.send(request);
    })
    .map_err(|error| error.to_string())?;

    let request = tauri::async_runtime::spawn_blocking(move || {
        receiver
            .recv()
            .map_err(|_| "notification permission request was interrupted".to_string())?
    })
    .await
    .map_err(|error| error.to_string())??;

    let status = service.complete_access_request(request).await?;
    Ok(status.as_str().to_string())
}

#[tauri::command]
pub fn get_windows_notifications(app: AppHandle) -> Result<Vec<WindowsNotification>, String> {
    let _ = app;
    service()?.list_toast_notifications()
}

#[tauri::command]
pub fn clear_windows_notifications() -> Result<(), String> {
    service()?.clear_notifications()
}

#[tauri::command]
pub fn remove_windows_notification(windows_id: u32) -> Result<(), String> {
    service()?.remove_notification(windows_id)
}

#[tauri::command]
pub fn open_windows_notification_app(app_id: String) -> Result<(), String> {
    service()?.open_notification_app(&app_id)
}

#[cfg(test)]
mod tests {
    use super::WindowsNotification;
    use ethra_core::events::ShellEvent;

    #[test]
    fn legacy_notification_alias_preserves_serialized_and_event_payload_shapes() {
        let notification = WindowsNotification {
            id: "app.example:7:1234".into(),
            windows_id: 7,
            app_id: "app.example".into(),
            app_name: "Example App".into(),
            title: "Hello".into(),
            body: "Notification body".into(),
            timestamp: 1_234,
            active: true,
        };
        let expected = serde_json::json!({
            "id": "app.example:7:1234",
            "windows_id": 7,
            "app_id": "app.example",
            "app_name": "Example App",
            "title": "Hello",
            "body": "Notification body",
            "timestamp": 1234,
            "active": true
        });

        assert_eq!(serde_json::to_value(&notification).unwrap(), expected);

        let event = ShellEvent::WindowsNotificationAdded(notification);
        assert_eq!(event.event_name(), "windows-notification-added");
        assert_eq!(event.payload(), expected);
    }
}
