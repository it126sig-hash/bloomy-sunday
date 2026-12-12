use ethra_core::audio::{AudioSessionInfo, OverlayHudEvent};
use std::collections::HashSet;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;
use windows::core::{Interface, PCSTR, PWSTR};
use windows::Win32::Foundation::{CloseHandle, S_OK};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{
    eMultimedia, eRender, AudioSessionStateActive, AudioSessionStateExpired, IAudioSessionControl2,
    IAudioSessionEnumerator, IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume,
    MMDeviceEnumerator,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::WindowsAndMessaging::{
    FindWindowA, IsWindowVisible, ShowWindow, SW_HIDE,
};

/// Hide the native Windows volume/brightness OSD flyout (`NativeHWNDHost`).
pub fn hide_native_osd() {
    unsafe {
        let class1 = PCSTR(c"NativeHWNDHost".as_ptr().cast::<u8>());
        if let Ok(hwnd) = FindWindowA(class1, PCSTR::null()) {
            if IsWindowVisible(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_HIDE);
            }
        }
    }
}

unsafe fn get_endpoint_volume() -> Option<IAudioEndpointVolume> {
    let enumerator: IMMDeviceEnumerator =
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
    let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia).ok()?;
    device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).ok()
}

/// Read current master volume `(0.0..=1.0, is_muted)`.
pub fn get_master_volume() -> (f32, bool) {
    unsafe {
        let com = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let res = get_endpoint_volume()
            .and_then(|ep| {
                let vol = ep.GetMasterVolumeLevelScalar().ok()?;
                let muted = ep.GetMute().ok()?.as_bool();
                Some((vol, muted))
            })
            .unwrap_or((0.5, false));
        if com {
            CoUninitialize();
        }
        res
    }
}

/// Set master volume (`0.0..=1.0`) and unmute if `volume > 0.0`.
pub fn set_master_volume(volume: f32) {
    let vol = volume.clamp(0.0, 1.0);
    unsafe {
        let com = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        if let Some(ep) = get_endpoint_volume() {
            let _ = ep.SetMasterVolumeLevelScalar(vol, std::ptr::null());
            if vol > 0.0 {
                let _ = ep.SetMute(false, std::ptr::null());
            }
        }
        if com {
            CoUninitialize();
        }
    }
}

unsafe fn process_image_path(pid: u32) -> Option<String> {
    let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
    let mut buf = [0u16; 1024];
    let mut size = buf.len() as u32;
    let ok = QueryFullProcessImageNameW(
        handle,
        PROCESS_NAME_WIN32,
        PWSTR(buf.as_mut_ptr()),
        &mut size,
    )
    .is_ok();
    let _ = CloseHandle(handle);
    if ok {
        Some(String::from_utf16_lossy(&buf[..size as usize]))
    } else {
        None
    }
}

unsafe fn for_each_audio_session<F: FnMut(&IAudioSessionControl2)>(mut f: F) {
    let Ok(enumerator): Result<IMMDeviceEnumerator, _> =
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
    else {
        return;
    };
    let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) else {
        return;
    };
    let Ok(manager) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
        return;
    };
    let Ok(session_enum): Result<IAudioSessionEnumerator, _> = manager.GetSessionEnumerator() else {
        return;
    };
    let count = session_enum.GetCount().unwrap_or(0);
    for i in 0..count {
        if let Ok(ctl) = session_enum.GetSession(i) {
            if let Ok(ctl2) = ctl.cast::<IAudioSessionControl2>() {
                f(&ctl2);
            }
        }
    }
}

/// Enumerate per-app WASAPI audio sessions on the default render device.
pub fn get_audio_sessions() -> Vec<AudioSessionInfo> {
    unsafe {
        let com = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let own_pid = std::process::id();
        let mut seen: HashSet<u32> = HashSet::new();
        let mut found: Vec<(AudioSessionInfo, bool)> = Vec::new();

        for_each_audio_session(|control| {
            if control.IsSystemSoundsSession() == S_OK {
                return;
            }
            let Ok(pid) = control.GetProcessId() else {
                return;
            };
            if pid == 0 || pid == own_pid || !seen.insert(pid) {
                return;
            }
            let state = control.GetState().unwrap_or_default();
            if state == AudioSessionStateExpired {
                seen.remove(&pid);
                return;
            }
            let Ok(volume_ctl) = control.cast::<ISimpleAudioVolume>() else {
                return;
            };
            let process_path = process_image_path(pid);
            let name = process_path
                .as_deref()
                .and_then(|p| Path::new(p).file_stem().and_then(|s| s.to_str()))
                .map(ToString::to_string)
                .unwrap_or_else(|| format!("Process {pid}"));

            found.push((
                AudioSessionInfo {
                    pid,
                    name,
                    process_path,
                    volume: volume_ctl.GetMasterVolume().unwrap_or(1.0),
                    is_muted: volume_ctl.GetMute().map(|m| m.as_bool()).unwrap_or(false),
                },
                state == AudioSessionStateActive,
            ));
        });

        if com {
            CoUninitialize();
        }

        found.sort_by(|a, b| {
            b.1.cmp(&a.1)
                .then_with(|| a.0.name.to_lowercase().cmp(&b.0.name.to_lowercase()))
        });
        found.into_iter().map(|(info, _)| info).collect()
    }
}

/// Set per-app session volume (`0.0..=1.0`).
pub fn set_app_volume(pid: u32, volume: f32) {
    let vol = volume.clamp(0.0, 1.0);
    unsafe {
        let com = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        for_each_audio_session(|control| {
            if control.GetProcessId().ok() != Some(pid) {
                return;
            }
            if let Ok(volume_ctl) = control.cast::<ISimpleAudioVolume>() {
                let _ = volume_ctl.SetMasterVolume(vol, std::ptr::null());
                if vol > 0.0 {
                    let _ = volume_ctl.SetMute(false, std::ptr::null());
                }
            }
        });
        if com {
            CoUninitialize();
        }
    }
}

/// Set per-app session mute state.
pub fn set_app_mute(pid: u32, muted: bool) {
    unsafe {
        let com = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        for_each_audio_session(|control| {
            if control.GetProcessId().ok() != Some(pid) {
                return;
            }
            if let Ok(volume_ctl) = control.cast::<ISimpleAudioVolume>() {
                let _ = volume_ctl.SetMute(muted, std::ptr::null());
            }
        });
        if com {
            CoUninitialize();
        }
    }
}

/// Poll master volume in a background thread and emit `OverlayHudEvent::VolumeChanged` on external changes.
pub fn start_volume_poll_worker(on_event: Arc<dyn Fn(OverlayHudEvent) + Send + Sync>) {
    std::thread::Builder::new()
        .name("ethra-volume-poll".to_string())
        .spawn(move || {
            let (mut last_vol, mut last_muted) = get_master_volume();
            loop {
                std::thread::sleep(Duration::from_millis(80));
                let (vol, muted) = get_master_volume();
                if (vol - last_vol).abs() > 0.005 || muted != last_muted {
                    last_vol = vol;
                    last_muted = muted;
                    on_event(OverlayHudEvent::VolumeChanged {
                        volume: vol,
                        is_muted: muted,
                    });
                }
            }
        })
        .ok();
}
