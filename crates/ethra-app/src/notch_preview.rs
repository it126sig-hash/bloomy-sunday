use super::{NotificationUiState, WindowsNotificationPayload};
use std::cmp::Reverse;
use std::time::{Duration, Instant};

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Preview {
    pub id: Option<String>,
    pub until: Instant,
    pub source: String,
    pub title: String,
    pub body: String,
    pub battery: Option<u8>,
    pub low: bool,
    duration: Duration,
}

impl Preview {
    // System events have no Windows toast ID and never enter the notification list.
    pub(super) fn new(
        id: Option<String>,
        source: &str,
        title: &str,
        body: &str,
        now: Instant,
    ) -> Self {
        let line = |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ");
        let longest = [source, title, body]
            .iter()
            .map(|s| s.chars().count())
            .max()
            .unwrap_or(0);
        let duration =
            Duration::from_millis(3000 + longest.saturating_sub(32).min(90) as u64 * 100);
        Self {
            id,
            until: now + duration,
            duration,
            battery: None,
            low: false,
            source: line(source),
            title: line(title),
            body: line(body),
        }
    }
}

pub(super) fn sync_preview(
    window: &super::NotchWindow,
    state: &std::sync::Mutex<NotificationUiState>,
    displayed_until: &mut Option<Instant>,
    dragging: bool,
) -> bool {
    let busy =
        dragging || window.get_expanded() || window.get_hover_active() || window.get_pinned();
    let mut state = state
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if busy
        || state
            .preview
            .as_ref()
            .is_some_and(|preview| preview.until <= Instant::now())
    {
        state.preview = None;
    }
    let until = state.preview.as_ref().map(|preview| preview.until);
    if let Some(preview) = &state.preview {
        let remaining = preview.until.saturating_duration_since(Instant::now());
        let elapsed = preview.duration.saturating_sub(remaining).as_secs_f32();
        let progress = (elapsed - 0.55) / (preview.duration.as_secs_f32() - 1.0);
        window.set_preview_progress(progress.clamp(0.0, 1.0));
    }
    if until == *displayed_until {
        return false;
    }
    let preview = state.preview.clone();
    drop(state);
    *displayed_until = until;
    let changed = window.get_preview_active() != preview.is_some();
    window.set_preview_active(preview.is_some());
    if let Some(preview) = preview {
        window.set_preview_percent(preview.battery.map(i32::from).unwrap_or(-1));
        window.set_preview_low(preview.low);
        window.set_preview_source(preview.source.into());
        window.set_preview_title(preview.title.into());
        window.set_preview_body(preview.body.into());
    }
    changed && !busy
}

impl NotificationUiState {
    // The event sink and periodic snapshots share the same notification IDs.
    pub(super) fn accept_notifications(
        &mut self,
        mut items: Vec<WindowsNotificationPayload>,
        unread: bool,
        now: Instant,
    ) {
        items.sort_by_key(|item| Reverse(item.timestamp));
        items.truncate(100);
        if self.initialized && unread {
            if let Some(latest) = items
                .first()
                .filter(|item| !self.seen_ids.contains(&item.id))
            {
                self.preview = Some(Preview::new(
                    Some(latest.id.clone()),
                    &latest.app_name,
                    &latest.title,
                    &latest.body,
                    now,
                ));
            }
            for item in &items {
                if !self.seen_ids.contains(&item.id) {
                    self.unread_ids.insert(item.id.clone());
                }
            }
        }
        self.initialized = true;
        self.seen_ids = items.iter().map(|item| item.id.clone()).collect();
        self.unread_ids.retain(|id| self.seen_ids.contains(id));
        self.notifications = items;
        self.reconcile_preview(now);
    }

    pub(super) fn reconcile_preview(&mut self, now: Instant) {
        if self.preview.as_ref().is_some_and(|preview| {
            preview.until <= now
                || preview
                    .id
                    .as_ref()
                    .is_some_and(|id| !self.notifications.iter().any(|item| &item.id == id))
        }) {
            self.preview = None;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notch::{remove_notification_from_state, upsert_notification};

    fn toast(id: u32) -> WindowsNotificationPayload {
        WindowsNotificationPayload {
            id: id.to_string(),
            windows_id: id,
            app_id: "app".into(),
            app_name: "App".into(),
            title: "Title".into(),
            body: "Body".into(),
            timestamp: i64::from(id),
            active: true,
        }
    }

    #[test]
    fn baseline_and_duplicate_events_are_silent() {
        let mut state = NotificationUiState::default();
        let now = Instant::now();
        state.accept_notifications(vec![toast(1)], true, now);
        assert!(state.preview.is_none() && state.unread_ids.is_empty());
        upsert_notification(&mut state, toast(2), true);
        let first = state.preview.clone().unwrap();
        state.accept_notifications(vec![toast(1), toast(2)], true, now + Duration::from_secs(1));
        assert_eq!(state.preview.as_ref(), Some(&first));
        state.reconcile_preview(first.until);
        assert!(state.preview.is_none());
    }

    #[test]
    fn burst_uses_latest_and_cancels_on_removal_or_clear() {
        let mut state = NotificationUiState::default();
        let now = Instant::now();
        state.accept_notifications(vec![], true, now);
        state.accept_notifications(vec![toast(2), toast(4), toast(3)], true, now);
        upsert_notification(&mut state, toast(1), true);
        assert_eq!(state.preview.as_ref().unwrap().id.as_deref(), Some("4"));
        remove_notification_from_state(&mut state, 4);
        assert!(state.preview.is_none());
        upsert_notification(&mut state, toast(5), true);
        assert_eq!(state.preview.as_ref().unwrap().id.as_deref(), Some("5"));
        state.accept_notifications(vec![], true, now);
        assert!(state.preview.is_none());
        state.accept_notifications(vec![toast(6)], false, now);
        assert!(state.preview.is_none() && state.unread_ids.is_empty());
    }

    #[test]
    fn system_preview_survives_empty_snapshot_until_expiry() {
        let now = Instant::now();
        let mut state = NotificationUiState {
            preview: Some(Preview::new(None, "Power", "Charging", "AC\non", now)),
            ..Default::default()
        };
        state.accept_notifications(vec![], true, now);
        assert_eq!(state.preview.as_ref().unwrap().body, "AC on");
        assert!(state.notifications.is_empty() && state.unread_ids.is_empty());
        state.reconcile_preview(now + Duration::from_secs(3));
        assert!(state.preview.is_none());
    }
}
