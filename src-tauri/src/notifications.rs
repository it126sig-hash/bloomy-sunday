pub use ethra_core::events::WindowsNotificationPayload as WindowsNotification;
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};
use windows::Foundation::TypedEventHandler;
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
use windows::UI::Notifications::Management::{
    UserNotificationListener, UserNotificationListenerAccessStatus,
};
use windows::UI::Notifications::{
    KnownNotificationBindings, NotificationKinds, UserNotification,
    UserNotificationChangedEventArgs, UserNotificationChangedKind,
};

const WINDOWS_EPOCH_OFFSET_MS: i64 = 11_644_473_600_000;

static LISTENER: OnceLock<Mutex<Option<(UserNotificationListener, i64)>>> = OnceLock::new();

fn listener_slot() -> &'static Mutex<Option<(UserNotificationListener, i64)>> {
    LISTENER.get_or_init(|| Mutex::new(None))
}

fn status_name(status: UserNotificationListenerAccessStatus) -> &'static str {
    if status == UserNotificationListenerAccessStatus::Allowed {
        "allowed"
    } else if status == UserNotificationListenerAccessStatus::Denied {
        "denied"
    } else {
        "not_requested"
    }
}

fn current_listener() -> Result<UserNotificationListener, String> {
    UserNotificationListener::Current().map_err(|error| error.message().to_string())
}

fn parse_notification(notification: &UserNotification) -> Result<WindowsNotification, String> {
    let notification_id = notification
        .Id()
        .map_err(|error| error.message().to_string())?;
    let creation_time = notification
        .CreationTime()
        .map_err(|error| error.message().to_string())?;
    let timestamp = creation_time.UniversalTime / 10_000 - WINDOWS_EPOCH_OFFSET_MS;

    let app_info = notification
        .AppInfo()
        .map_err(|error| error.message().to_string())?;
    // `Id()` is only the package-relative id (often just "App"); the shell
    // needs the full AppUserModelID to launch the app via shell:AppsFolder.
    let app_id = app_info
        .AppUserModelId()
        .map(|value| value.to_string())
        .ok()
        .filter(|value| !value.is_empty())
        .or_else(|| app_info.Id().map(|value| value.to_string()).ok())
        .unwrap_or_default();
    let app_name = app_info
        .DisplayInfo()
        .and_then(|info| info.DisplayName())
        .map(|value| value.to_string())
        .unwrap_or_else(|_| "Windows app".to_string());

    let mut text = Vec::new();
    if let Ok(toast) = notification
        .Notification()
        .and_then(|value| value.Visual())
        .and_then(|visual| {
            KnownNotificationBindings::ToastGeneric()
                .and_then(|binding| visual.GetBinding(&binding))
        })
        .and_then(|binding| binding.GetTextElements())
    {
        for index in 0..toast.Size().unwrap_or(0) {
            if let Ok(element) = toast.GetAt(index) {
                if let Ok(value) = element.Text() {
                    let value = value.to_string();
                    if !value.trim().is_empty() {
                        text.push(value);
                    }
                }
            }
        }
    }

    let title = text.first().cloned().unwrap_or_default();
    let body = text.iter().skip(1).cloned().collect::<Vec<_>>().join("\n");

    Ok(WindowsNotification {
        id: format!("{}:{}:{}", app_id, notification_id, timestamp),
        windows_id: notification_id,
        app_id,
        app_name,
        title,
        body,
        timestamp,
        active: true,
    })
}

fn get_notifications(
    listener: &UserNotificationListener,
) -> Result<Vec<WindowsNotification>, String> {
    let notifications = listener
        .GetNotificationsAsync(NotificationKinds::Toast)
        .and_then(|operation| operation.join())
        .map_err(|error| error.message().to_string())?;
    let mut result = Vec::new();
    for index in 0..notifications.Size().unwrap_or(0) {
        if let Ok(notification) = notifications.GetAt(index) {
            if let Ok(parsed) = parse_notification(&notification) {
                result.push(parsed);
            }
        }
    }
    result.sort_by(|left, right| right.timestamp.cmp(&left.timestamp));
    Ok(result)
}

fn start_listener(app: AppHandle, listener: UserNotificationListener) -> Result<(), String> {
    let mut registered = listener_slot()
        .lock()
        .map_err(|_| "notification listener lock failed".to_string())?;
    if registered.is_some() {
        return Ok(());
    }

    let event_listener = listener.clone();
    let event_app = app;
    let token = listener
        .NotificationChanged(&TypedEventHandler::new(
            move |_: windows::core::Ref<'_, UserNotificationListener>,
                  args: windows::core::Ref<'_, UserNotificationChangedEventArgs>| {
                let Some(args) = args.as_ref() else {
                    return Ok(());
                };
                let Ok(notification_id) = args.UserNotificationId() else {
                    return Ok(());
                };

                if args.ChangeKind().ok() == Some(UserNotificationChangedKind::Added) {
                    if let Ok(notification) = event_listener.GetNotification(notification_id) {
                        if let Ok(notification) = parse_notification(&notification) {
                            let _ = event_app.emit("windows-notification-added", notification);
                        }
                    }
                } else {
                    let _ = event_app.emit("windows-notification-removed", notification_id);
                }
                Ok(())
            },
        ))
        .map_err(|error| error.message().to_string())?;
    *registered = Some((listener, token));
    Ok(())
}

#[tauri::command]
pub fn windows_notification_access_status() -> String {
    current_listener()
        .and_then(|listener| {
            listener
                .GetAccessStatus()
                .map_err(|error| error.message().to_string())
        })
        .map(status_name)
        .unwrap_or("unavailable")
        .to_string()
}

#[tauri::command]
pub async fn request_windows_notification_access(app: AppHandle) -> Result<String, String> {
    let (sender, receiver) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let result = current_listener().and_then(|listener| {
            listener
                .RequestAccessAsync()
                .map(|operation| (listener, operation))
                .map_err(|error| error.message().to_string())
        });
        let _ = sender.send(result);
    })
    .map_err(|error| error.to_string())?;

    let (listener, operation) = tauri::async_runtime::spawn_blocking(move || {
        receiver
            .recv()
            .map_err(|_| "notification permission request was interrupted".to_string())?
    })
    .await
    .map_err(|error| error.to_string())??;

    let status = operation
        .await
        .map_err(|error| error.message().to_string())?;
    if status == UserNotificationListenerAccessStatus::Allowed {
        start_listener(app, listener)?;
        Ok("allowed".to_string())
    } else {
        Ok(status_name(status).to_string())
    }
}

#[tauri::command]
pub fn get_windows_notifications(app: AppHandle) -> Result<Vec<WindowsNotification>, String> {
    let listener = current_listener()?;
    if listener
        .GetAccessStatus()
        .map_err(|error| error.message().to_string())?
        != UserNotificationListenerAccessStatus::Allowed
    {
        return Ok(Vec::new());
    }
    start_listener(app, listener.clone())?;
    get_notifications(&listener)
}

#[tauri::command]
pub fn clear_windows_notifications() -> Result<(), String> {
    let listener = current_listener()?;
    listener
        .ClearNotifications()
        .map_err(|error| error.message().to_string())
}

#[tauri::command]
pub fn remove_windows_notification(windows_id: u32) -> Result<(), String> {
    let listener = current_listener()?;
    listener
        .RemoveNotification(windows_id)
        .map_err(|error| error.message().to_string())
}

#[tauri::command]
pub fn open_windows_notification_app(app_id: String) -> Result<(), String> {
    let app_id = app_id.trim();
    // Win32 AUMIDs may contain `\` (e.g. `{GUID}\app.exe`), but never `:` or `/`.
    if app_id.is_empty()
        || app_id.len() > 512
        || app_id
            .chars()
            .any(|character| matches!(character, '/' | ':'))
        || app_id.contains("..")
    {
        return Err("invalid Windows app id".to_string());
    }

    let target = format!("shell:AppsFolder\\{app_id}");
    let verb: Vec<u16> = "open".encode_utf16().chain(std::iter::once(0)).collect();
    let target: Vec<u16> = target.encode_utf16().chain(std::iter::once(0)).collect();
    let result = unsafe {
        ShellExecuteW(
            None,
            windows::core::PCWSTR(verb.as_ptr()),
            windows::core::PCWSTR(target.as_ptr()),
            None,
            None,
            SW_SHOWNORMAL,
        )
    };
    if result.0 as usize <= 32 {
        return Err(format!(
            "Windows could not open the notification app ({})",
            result.0 as usize
        ));
    }
    Ok(())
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
