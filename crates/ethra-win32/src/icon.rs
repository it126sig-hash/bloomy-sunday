use ethra_core::types::RgbaImageData;
use std::collections::HashMap;
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::sync::{Mutex, OnceLock};
use windows::core::PCWSTR;
use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::Graphics::Gdi::{
    CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
    BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP,
};
use windows::Win32::UI::Shell::{SHGetFileInfoW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON};
use windows::Win32::UI::WindowsAndMessaging::{
    DestroyIcon, GetClassLongPtrW, GetIconInfo, SendMessageTimeoutW, GCLP_HICON, GCLP_HICONSM,
    HICON, ICONINFO, ICON_BIG, ICON_SMALL, ICON_SMALL2, SMTO_ABORTIFHUNG, WM_GETICON,
};

static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<RgbaImageData>>>> = OnceLock::new();

fn icon_cache() -> &'static Mutex<HashMap<String, Option<RgbaImageData>>> {
    ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Convert an `HICON` directly to an in-memory `RgbaImageData` buffer via GDI `GetDIBits`.
pub fn hicon_to_rgba(hicon: HICON) -> Option<RgbaImageData> {
    if hicon.0.is_null() {
        return None;
    }
    unsafe {
        let mut icon_info = ICONINFO::default();
        if GetIconInfo(hicon, &mut icon_info).is_err() {
            return None;
        }
        let color_bmp: HBITMAP = icon_info.hbmColor;
        let mask_bmp: HBITMAP = icon_info.hbmMask;

        let result = if !color_bmp.0.is_null() {
            extract_color_bitmap(color_bmp, mask_bmp)
        } else {
            None
        };

        if !color_bmp.0.is_null() {
            let _ = DeleteObject(color_bmp.into());
        }
        if !mask_bmp.0.is_null() {
            let _ = DeleteObject(mask_bmp.into());
        }
        result
    }
}

unsafe fn extract_color_bitmap(color_bmp: HBITMAP, mask_bmp: HBITMAP) -> Option<RgbaImageData> {
    let mut bmp = BITMAP::default();
    if GetObjectW(
        color_bmp.into(),
        std::mem::size_of::<BITMAP>() as i32,
        Some(&mut bmp as *mut _ as *mut _),
    ) == 0
    {
        return None;
    }

    let width = bmp.bmWidth;
    let height = bmp.bmHeight;
    if width <= 0 || height <= 0 {
        return None;
    }

    let hdc = CreateCompatibleDC(None);
    if hdc.0.is_null() {
        return None;
    }

    let mut bmi = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width,
            biHeight: -height, // top-down
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };

    let pixel_count = (width as usize) * (height as usize);
    let mut bgra = vec![0u8; pixel_count * 4];
    let rows = GetDIBits(
        hdc,
        color_bmp,
        0,
        height as u32,
        Some(bgra.as_mut_ptr() as *mut _),
        &mut bmi,
        DIB_RGB_COLORS,
    );

    if rows == 0 {
        let _ = DeleteDC(hdc);
        return None;
    }

    // Check if alpha channel is completely zero (legacy GDI icons)
    let has_alpha = bgra.as_chunks::<4>().0.iter().any(|px| px[3] != 0);
    if !has_alpha && !mask_bmp.0.is_null() {
        let mut mask_bgra = vec![0u8; pixel_count * 4];
        let mask_rows = GetDIBits(
            hdc,
            mask_bmp,
            0,
            height as u32,
            Some(mask_bgra.as_mut_ptr() as *mut _),
            &mut bmi,
            DIB_RGB_COLORS,
        );
        if mask_rows != 0 {
            for (px, mpx) in bgra
                .as_chunks_mut::<4>()
                .0
                .iter_mut()
                .zip(mask_bgra.as_chunks::<4>().0.iter())
            {
                px[3] = if mpx[0] == 0 { 255 } else { 0 };
            }
        }
    }

    let _ = DeleteDC(hdc);

    // Convert BGRA -> RGBA in place
    for px in bgra.as_chunks_mut::<4>().0 {
        px.swap(0, 2);
    }

    Some(RgbaImageData {
        width: width as u32,
        height: height as u32,
        rgba: bgra,
    })
}

/// Extract an application icon as RGBA for a window (`hwnd` + `path`), with in-memory caching.
pub fn get_window_icon_rgba(hwnd: isize, path: &str) -> Option<RgbaImageData> {
    let cache_key = if !path.is_empty() {
        path.to_lowercase()
    } else {
        format!("hwnd:{hwnd}")
    };

    if let Ok(guard) = icon_cache().lock() {
        if let Some(cached) = guard.get(&cache_key) {
            return cached.clone();
        }
    }

    let rgba = unsafe { extract_icon_for_window(HWND(hwnd as *mut _), path) };

    if let Ok(mut guard) = icon_cache().lock() {
        guard.insert(cache_key, rgba.clone());
    }

    rgba
}

unsafe fn extract_icon_for_window(hwnd: HWND, path: &str) -> Option<RgbaImageData> {
    if !hwnd.0.is_null() {
        for icon_type in [ICON_BIG, ICON_SMALL2, ICON_SMALL] {
            let mut result = 0usize;
            let ok = SendMessageTimeoutW(
                hwnd,
                WM_GETICON,
                WPARAM(icon_type as usize),
                LPARAM(0),
                SMTO_ABORTIFHUNG,
                100,
                Some(&mut result),
            );
            if ok.0 != 0 && result != 0 {
                if let Some(rgba) = hicon_to_rgba(HICON(result as *mut _)) {
                    return Some(rgba);
                }
            }
        }

        for index in [GCLP_HICON, GCLP_HICONSM] {
            let hicon_ptr = GetClassLongPtrW(hwnd, index);
            if hicon_ptr != 0 {
                if let Some(rgba) = hicon_to_rgba(HICON(hicon_ptr as *mut _)) {
                    return Some(rgba);
                }
            }
        }
    }

    if !path.is_empty() && !path.contains('!') {
        let wide: Vec<u16> = OsStr::new(path).encode_wide().chain(Some(0)).collect();
        let mut shfi = SHFILEINFOW::default();
        let res = SHGetFileInfoW(
            PCWSTR(wide.as_ptr()),
            Default::default(),
            Some(&mut shfi),
            std::mem::size_of::<SHFILEINFOW>() as u32,
            SHGFI_ICON | SHGFI_LARGEICON,
        );
        if res != 0 && !shfi.hIcon.0.is_null() {
            let rgba = hicon_to_rgba(shfi.hIcon);
            let _ = DestroyIcon(shfi.hIcon);
            return rgba;
        }
    }

    None
}
