use std::sync::Arc;

use ethra_core::events::{EventSink, EventSinkError, ShellEvent};

/// Publishes typed core events on Slint's UI event loop.
///
/// The injected dispatcher runs on the UI thread and can forward events to the
/// active Slint component or host-side domain bridge.
pub struct SlintEventSink {
    dispatcher: Arc<dyn Fn(String, serde_json::Value) + Send + Sync + 'static>,
}

impl SlintEventSink {
    pub fn new(
        dispatcher: impl Fn(String, serde_json::Value) + Send + Sync + 'static,
    ) -> Self {
        Self {
            dispatcher: Arc::new(dispatcher),
        }
    }
}

impl EventSink for SlintEventSink {
    fn emit(&self, event: ShellEvent) -> Result<(), EventSinkError> {
        let name = event.event_name().to_owned();
        let payload = event.payload();
        let dispatcher = Arc::clone(&self.dispatcher);

        slint::invoke_from_event_loop(move || dispatcher(name, payload))
            .map_err(|error| EventSinkError::new(error.to_string()))
    }
}
