use ethra_core::audio::OverlayHudEvent;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use wmi::{COMLibrary, Variant, WMIConnection};

#[derive(Deserialize)]
#[serde(rename = "WmiMonitorBrightness")]
struct WmiMonitorBrightness {
    #[serde(rename = "CurrentBrightness")]
    current_brightness: u8,
}

#[derive(Deserialize)]
#[serde(rename = "WmiMonitorBrightnessMethods")]
struct WmiMonitorBrightnessMethods {}

/// Query current internal display brightness (`0..=100`) via WMI, if supported.
pub fn get_brightness() -> Option<u32> {
    let com = COMLibrary::new().ok()?;
    let wmi_con = WMIConnection::with_namespace_path("ROOT\\WMI", com).ok()?;
    let results: Vec<WmiMonitorBrightness> = wmi_con.query().ok()?;
    results.first().map(|r| r.current_brightness as u32)
}

/// Set internal display brightness (`0..=100`) via WMI `WmiMonitorBrightnessMethods`.
pub fn set_brightness(brightness: u32) {
    let level = brightness.min(100) as u8;
    let Ok(com) = COMLibrary::new() else {
        return;
    };
    let Ok(wmi_con) = WMIConnection::with_namespace_path("ROOT\\WMI", com) else {
        return;
    };
    let Ok(instances): Result<Vec<HashMap<String, Variant>>, _> =
        wmi_con.raw_query("SELECT InstanceName FROM WmiMonitorBrightnessMethods")
    else {
        return;
    };
    for inst in instances {
        if let Some(Variant::String(instance_name)) = inst.get("InstanceName") {
            let mut params = HashMap::new();
            params.insert("Timeout".to_string(), Variant::UI4(0));
            params.insert("Brightness".to_string(), Variant::UI1(level));
            let escaped = instance_name.replace('\\', "\\\\").replace('\'', "\\'");
            let path = format!("WmiMonitorBrightnessMethods.InstanceName='{escaped}'");
            let _ = wmi_con.exec_instance_method::<WmiMonitorBrightnessMethods, _, HashMap<String, Variant>>(
                "WmiSetBrightness",
                &path,
                params,
            );
        }
    }
}

/// Poll WMI brightness in a background thread and emit `OverlayHudEvent::BrightnessChanged` on changes.
pub fn start_brightness_poll_worker(on_event: Arc<dyn Fn(OverlayHudEvent) + Send + Sync>) {
    std::thread::Builder::new()
        .name("ethra-brightness-poll".to_string())
        .spawn(move || {
            let mut last = get_brightness();
            if last.is_none() {
                // Desktop monitor without WMI brightness support; no need to poll aggressively.
                return;
            }
            loop {
                std::thread::sleep(Duration::from_millis(120));
                let cur = get_brightness();
                if let (Some(c), Some(l)) = (cur, last) {
                    if c != l {
                        last = Some(c);
                        on_event(OverlayHudEvent::BrightnessChanged { brightness: c });
                    }
                }
            }
        })
        .ok();
}
