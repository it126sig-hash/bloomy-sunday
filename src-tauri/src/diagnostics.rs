use std::fs;
use std::path::PathBuf;
use std::sync::OnceLock;

use ethra_core::diagnostics::DiagnosticsLogger;

static LOGGER: OnceLock<DiagnosticsLogger> = OnceLock::new();

pub fn initialize() {
    let Some(local_data) = std::env::var_os("LOCALAPPDATA") else {
        return;
    };
    let directory = PathBuf::from(local_data).join("com.sehaz.bloom");
    if fs::create_dir_all(&directory).is_err() {
        return;
    }
    let _ = LOGGER.set(DiagnosticsLogger::new(directory.join("diagnostics.log")));

    let previous_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let location = info
            .location()
            .map(|location| format!("{}:{}", location.file(), location.line()))
            .unwrap_or_else(|| "unknown".into());
        let message = info
            .payload()
            .downcast_ref::<&str>()
            .map(|value| (*value).to_string())
            .or_else(|| info.payload().downcast_ref::<String>().cloned())
            .unwrap_or_else(|| "unknown panic".into());
        record("panic", &format!("at={location} message={message}"));
        previous_hook(info);
    }));
    // Keep the version from the Tauri package; the core logger has no Cargo version macro.
    record("startup", concat!("version=", env!("CARGO_PKG_VERSION")));
}

pub fn record(event: &str, detail: &str) {
    if let Some(logger) = LOGGER.get() {
        logger.record(event, detail);
    }
}
