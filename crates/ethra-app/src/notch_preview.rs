use super::{NotificationUiState, WindowsNotificationPayload};
use std::cmp::Reverse;
use std::time::{Duration, Instant};

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Preview {
    pub id: String,
    pub until: Instant,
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
                self.preview = Some(Preview {
                    id: latest.id.clone(),
                    until: now + Duration::from_secs(3),
                });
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
            preview.until <= now || !self.notifications.iter().any(|item| item.id == preview.id)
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
        assert_eq!(state.preview.as_ref().unwrap().id, "4");
        remove_notification_from_state(&mut state, 4);
        assert!(state.preview.is_none());
        upsert_notification(&mut state, toast(5), true);
        assert_eq!(state.preview.as_ref().unwrap().id, "5");
        state.accept_notifications(vec![], true, now);
        assert!(state.preview.is_none());
        state.accept_notifications(vec![toast(6)], false, now);
        assert!(state.preview.is_none() && state.unread_ids.is_empty());
    }
}
