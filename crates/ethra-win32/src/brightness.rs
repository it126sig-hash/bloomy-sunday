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
            let _ = wmi_con
                .exec_instance_method::<WmiMonitorBrightnessMethods, _, HashMap<String, Variant>>(
                    "WmiSetBrightness",
                    &path,
                    params,
                );
        }
    }
}

fn set_physical_monitors_brightness(brightness: u32) {
    unsafe {
        use windows::Win32::Foundation::{LPARAM, RECT};
        use windows::Win32::Graphics::Gdi::{EnumDisplayMonitors, HDC, HMONITOR};
        use windows::core::BOOL;

        unsafe extern "system" fn monitor_enum_proc(
            hmonitor: HMONITOR,
            _: HDC,
            _: *mut RECT,
            lparam: LPARAM,
        ) -> BOOL {
            let brightness = lparam.0 as u32;
            #[repr(C)]
            #[derive(Clone, Copy)]
            struct PhysicalMonitor {
                handle: usize,
                description: [u16; 128],
            }
            #[link(name = "dxva2")]
            unsafe extern "system" {
                fn GetNumberOfPhysicalMonitorsFromHMONITOR(
                    monitor: HMONITOR,
                    count: *mut u32,
                ) -> BOOL;
                fn GetPhysicalMonitorsFromHMONITOR(
                    monitor: HMONITOR,
                    array_size: u32,
                    monitors: *mut PhysicalMonitor,
                ) -> BOOL;
                fn DestroyPhysicalMonitors(array_size: u32, monitors: *mut PhysicalMonitor)
                -> BOOL;
                fn SetMonitorBrightness(monitor: usize, brightness: u32) -> BOOL;
            }

            let mut count = 0u32;
            if unsafe { GetNumberOfPhysicalMonitorsFromHMONITOR(hmonitor, &mut count) }.as_bool()
                && count > 0
            {
                let mut monitors = vec![std::mem::zeroed::<PhysicalMonitor>(); count as usize];
                if unsafe {
                    GetPhysicalMonitorsFromHMONITOR(hmonitor, count, monitors.as_mut_ptr())
                }
                .as_bool()
                {
                    for monitor in &monitors {
                        if monitor.handle != 0 {
                            let _ = unsafe { SetMonitorBrightness(monitor.handle, brightness) };
                        }
                    }
                    let _ = unsafe { DestroyPhysicalMonitors(count, monitors.as_mut_ptr()) };
                }
            }
            true.into()
        }

        let _ = EnumDisplayMonitors(
            None,
            None,
            Some(monitor_enum_proc),
            LPARAM(brightness as isize),
        );
    }
}

/// Run coalesced brightness writes for internal WMI panels and external DXVA2 monitors.
pub fn start_brightness_set_worker(rx: std::sync::mpsc::Receiver<u32>) {
    std::thread::spawn(move || unsafe {
        use windows::Win32::System::Com::{
            CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx, CoSetProxyBlanket,
            CoUninitialize, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE,
        };
        use windows::Win32::System::Variant::{VARENUM, VARIANT, VariantClear};
        use windows::Win32::System::Wmi::{
            IWbemClassObject, IWbemLocator, WBEM_GENERIC_FLAG_TYPE, WbemLocator,
        };

        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let locator: IWbemLocator = match CoCreateInstance(&WbemLocator, None, CLSCTX_ALL) {
            Ok(locator) => locator,
            Err(_) => {
                CoUninitialize();
                return;
            }
        };
        let namespace = windows::core::BSTR::from("root\\WMI");
        let empty_bstr = windows::core::BSTR::new();
        let services = match locator.ConnectServer(
            &namespace,
            &empty_bstr,
            &empty_bstr,
            &empty_bstr,
            0,
            &empty_bstr,
            None,
        ) {
            Ok(services) => services,
            Err(_) => {
                CoUninitialize();
                return;
            }
        };

        // Without proxy impersonation, WMI may reject writes when process-wide
        // COM security has not been initialized.
        let _ = CoSetProxyBlanket(
            &services,
            10,
            0,
            windows::core::PCWSTR::null(),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        );

        let set_brightness_params = {
            let mut class_def: Option<IWbemClassObject> = None;
            let mut in_cls: Option<IWbemClassObject> = None;
            if services
                .GetObject(
                    &windows::core::BSTR::from("WmiMonitorBrightnessMethods"),
                    WBEM_GENERIC_FLAG_TYPE(0),
                    None,
                    Some(&mut class_def),
                    None,
                )
                .is_ok()
            {
                if let Some(ref class_def) = class_def {
                    let _ = class_def.GetMethod(
                        windows::core::w!("WmiSetBrightness"),
                        0i32,
                        &mut in_cls,
                        std::ptr::null_mut(),
                    );
                }
            }
            in_cls
        };

        while let Ok(mut brightness) = rx.recv() {
            while let Ok(newer) = rx.try_recv() {
                brightness = newer;
            }
            let brightness = brightness.min(100);
            let wql = windows::core::BSTR::from("WQL");
            let query = windows::core::BSTR::from("SELECT * FROM WmiMonitorBrightnessMethods");
            if let Ok(enum_obj) = services.ExecQuery(&wql, &query, WBEM_GENERIC_FLAG_TYPE(0), None)
            {
                let mut row = [None::<IWbemClassObject>; 1];
                let mut returned = 0u32;
                while enum_obj.Next(-1i32, &mut row, &mut returned).is_ok() && returned > 0 {
                    if let Some(obj) = row[0].take() {
                        let mut var = VARIANT::default();
                        if obj
                            .Get(windows::core::w!("__RELPATH"), 0i32, &mut var, None, None)
                            .is_ok()
                        {
                            let relpath = var.Anonymous.Anonymous.Anonymous.bstrVal.to_string();
                            let _ = VariantClear(&mut var);
                            if !relpath.is_empty() {
                                let object_path = windows::core::BSTR::from(relpath.as_str());
                                let method_name = windows::core::BSTR::from("WmiSetBrightness");
                                if let Some(ref in_cls) = set_brightness_params {
                                    if let Ok(in_params) = in_cls.SpawnInstance(0i32) {
                                        let mut brightness_var = VARIANT::default();
                                        let brightness_anon =
                                            &mut brightness_var.Anonymous.Anonymous;
                                        brightness_anon.vt = VARENUM(17); // VT_UI1
                                        brightness_anon.Anonymous.bVal = brightness as u8;
                                        let _ = in_params.Put(
                                            windows::core::w!("Brightness"),
                                            0i32,
                                            &brightness_var,
                                            0,
                                        );

                                        let mut timeout_var = VARIANT::default();
                                        let timeout_anon = &mut timeout_var.Anonymous.Anonymous;
                                        timeout_anon.vt = VARENUM(3); // VT_I4
                                        timeout_anon.Anonymous.lVal = 0i32;
                                        let _ = in_params.Put(
                                            windows::core::w!("Timeout"),
                                            0i32,
                                            &timeout_var,
                                            0,
                                        );

                                        let _ = services.ExecMethod(
                                            &object_path,
                                            &method_name,
                                            WBEM_GENERIC_FLAG_TYPE(0),
                                            None,
                                            Some(&in_params),
                                            None,
                                            None,
                                        );
                                    }
                                }
                            }
                        }
                    }
                }
            }
            set_physical_monitors_brightness(brightness);
        }
        CoUninitialize();
    });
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
