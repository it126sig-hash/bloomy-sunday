use std::cell::RefCell;
use std::error::Error;
use std::io;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::rc::Rc;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::time::{Duration, Instant};

use slint::{Timer, TimerMode};
use tray_icon::menu::MenuEvent;
use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::{
    CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, HANDLE, WAIT_OBJECT_0,
};
use windows::Win32::System::Threading::{
    CreateEventW, CreateMutexW, OpenEventW, SetEvent, WaitForSingleObject, EVENT_MODIFY_STATE,
};

const POLL: Duration = Duration::from_millis(100);
const OPEN_SETTINGS: PCWSTR = w!("BloomSlintOpenSettings");

pub(super) fn shutdown_timer(stopping: Arc<AtomicBool>) -> Timer {
    let timer = Timer::default();
    timer.start(TimerMode::Repeated, POLL, move || {
        if stopping.load(Ordering::Acquire) {
            let _ = slint::quit_event_loop();
        }
    });
    timer
}

struct KernelHandle(HANDLE);

impl Drop for KernelHandle {
    fn drop(&mut self) {
        let _ = unsafe { CloseHandle(self.0) };
    }
}

pub(super) fn request_settings() -> windows::core::Result<()> {
    let event = KernelHandle(unsafe { OpenEventW(EVENT_MODIFY_STATE, false, OPEN_SETTINGS)? });
    unsafe { SetEvent(event.0) }
}

#[derive(Default)]
struct Workers {
    shell: Vec<Child>,
    settings: Option<Child>,
}

impl Drop for Workers {
    fn drop(&mut self) {
        let children = self.shell.iter_mut().chain(self.settings.iter_mut());
        for child in children {
            drop(child.stdin.take());
        }
        let deadline = Instant::now() + Duration::from_secs(5);
        for child in self.shell.iter_mut().chain(self.settings.iter_mut()) {
            loop {
                match child.try_wait() {
                    Ok(Some(_)) => break,
                    Ok(None) if Instant::now() < deadline => std::thread::sleep(POLL),
                    _ => {
                        // The independent Dock watchdog handles forced termination.
                        let _ = child.kill();
                        let _ = child.wait();
                        break;
                    }
                }
            }
        }
    }
}

fn spawn(executable: &Path, args: &[&str]) -> io::Result<Child> {
    Command::new(executable)
        .args(args)
        .arg(ethra_core::managed_process::FLAG)
        .stdin(Stdio::piped())
        .spawn()
        .map_err(|error| io::Error::new(error.kind(), format!("{}: {error}", executable.display())))
}

pub(super) fn run() -> Result<(), Box<dyn Error>> {
    let handle = unsafe { CreateMutexW(None, false, w!("BloomSlintLauncher"))? };
    let already_running = unsafe { GetLastError() } == ERROR_ALREADY_EXISTS;
    let _instance = KernelHandle(handle);
    if already_running {
        return Ok(());
    }

    super::select_app_renderer("software")?;
    let settings_request =
        KernelHandle(unsafe { CreateEventW(None, false, false, OPEN_SETTINGS)? });
    let executable = std::env::current_exe()?;
    let overlay = executable.with_file_name("ethra-overlay.exe");
    let mut workers = Workers::default();
    workers.shell.push(spawn(&overlay, &[])?);
    workers.shell.push(spawn(&executable, &["--notch"])?);
    workers.shell.push(spawn(&executable, &["--dock"])?);
    let workers = Rc::new(RefCell::new(workers));

    let _tray = super::create_tray_icon(super::TrayMenuMode::Launcher)?;
    let timer = Timer::default();
    let workers_for_timer = workers.clone();
    timer.start(TimerMode::Repeated, POLL, move || {
        let mut workers = workers_for_timer.borrow_mut();
        if workers
            .shell
            .iter_mut()
            .any(|child| !matches!(child.try_wait(), Ok(None)))
        {
            let _ = slint::quit_event_loop();
            return;
        }
        if workers
            .settings
            .as_mut()
            .is_some_and(|child| matches!(child.try_wait(), Ok(Some(_))))
        {
            workers.settings = None;
        }
        let mut open_settings =
            unsafe { WaitForSingleObject(settings_request.0, 0) } == WAIT_OBJECT_0;
        while let Ok(event) = MenuEvent::receiver().try_recv() {
            match event.id().as_ref() {
                "quit" => {
                    let _ = slint::quit_event_loop();
                    return;
                }
                "show-settings" => open_settings = true,
                _ => {}
            }
        }
        if open_settings && workers.settings.is_none() {
            match spawn(&executable, &["--settings"]) {
                Ok(child) => workers.settings = Some(child),
                Err(error) => eprintln!("Could not open Bloom Settings: {error}"),
            }
        }
    });
    slint::run_event_loop_until_quit()?;
    Ok(())
}
