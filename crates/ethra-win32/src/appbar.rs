use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::UI::Shell::{
    ABE_BOTTOM, ABE_TOP, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE, ABM_SETPOS, APPBARDATA,
    SHAppBarMessage,
};

/// Owns a single Notch AppBar registration and removes it when the host exits.
pub struct NotchAppBar {
    hwnd: HWND,
    registered: bool,
}

impl NotchAppBar {
    /// Registers and positions the Notch at the requested monitor edge.
    /// `reserve_height` is zero for Bloom's current legacy behavior, which does
    /// not reserve desktop work area in any notch mode.
    pub fn register(
        hwnd: HWND,
        monitor: RECT,
        bottom: bool,
        reserve_height: i32,
    ) -> Result<Self, String> {
        if hwnd.0.is_null() {
            return Err("Notch AppBar HWND cannot be null".into());
        }

        let mut owner = Self {
            hwnd,
            registered: false,
        };
        let mut data = appbar_data(hwnd);
        let registered = unsafe { SHAppBarMessage(ABM_NEW, &mut data) };
        if registered == 0 {
            return Err("Windows rejected Notch AppBar registration".into());
        }
        owner.registered = true;

        let edge = if bottom { ABE_BOTTOM } else { ABE_TOP };
        let requested = edge_rect(monitor, edge, reserve_height.max(0));
        data.uEdge = edge;
        data.rc = requested;
        unsafe {
            SHAppBarMessage(ABM_QUERYPOS, &mut data);
            data.rc = edge_rect(data.rc, edge, reserve_height.max(0));
            SHAppBarMessage(ABM_SETPOS, &mut data);
        }

        Ok(owner)
    }
}

impl Drop for NotchAppBar {
    fn drop(&mut self) {
        if self.registered {
            let mut data = appbar_data(self.hwnd);
            unsafe { SHAppBarMessage(ABM_REMOVE, &mut data) };
            self.registered = false;
        }
    }
}

fn appbar_data(hwnd: HWND) -> APPBARDATA {
    APPBARDATA {
        cbSize: std::mem::size_of::<APPBARDATA>() as u32,
        hWnd: hwnd,
        uCallbackMessage: 0x8041,
        ..Default::default()
    }
}

fn edge_rect(monitor: RECT, edge: u32, reserve: i32) -> RECT {
    if edge == ABE_BOTTOM {
        RECT {
            left: monitor.left,
            top: monitor.bottom - reserve,
            right: monitor.right,
            bottom: monitor.bottom,
        }
    } else {
        RECT {
            left: monitor.left,
            top: monitor.top,
            right: monitor.right,
            bottom: monitor.top + reserve,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zero_reservation_keeps_legacy_top_edge_flush() {
        let monitor = RECT {
            left: -1920,
            top: 0,
            right: 0,
            bottom: 1080,
        };
        assert_eq!(edge_rect(monitor, ABE_TOP, 0).bottom, 0);
        assert_eq!(edge_rect(monitor, ABE_BOTTOM, 0).top, 1080);
    }
}
