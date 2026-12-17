# Overlay

## Ringkasan dan batas

Overlay legacy memakai webview Tauri `overlay` (`src/Overlay.tsx`); hybrid Slint menggunakan sidecar `ethra-overlay` dan `ui/windows/overlay.slint`. Sidecar mencakup Alt+Tab, controls OSD/mixer per-app dengan icon RGBA, screen corners, splash, dan hook Win32 selama Tauri tetap menjadi host produksi.

## Kontrak

- Alt+Tab Slint memakai `ShellEvent`/`AltTabEvent` dari hook Win32 yang diteruskan bridge (`open`, `cycle`, `confirm`, `close`, `edge hover`); panel Slint tidak menambah IPC Tauri. Overlay legacy memakai IPC/event Tauri yang dipetakan pada [inventaris](../../code-inventory.md).
- Settings yang relevan meliputi `bloom-alttab-position`, `bloom-alttab-enabled`, `bloom-alttab-edge-trigger`, `bloom-overlay-display` dan `bloom-corners-*`; bentuk dan default resmi ada di [SETTINGS.md](../../../SETTINGS.md). Perubahan #004 tidak mengubah key atau kontrak.
- Sidecar diluncurkan oleh `src-tauri/src/main.rs`; shutdown memanggil `kill_slint_overlay_sidecar()` dan menunggu child keluar. Tidak ada IPC atau event Tauri baru dari #005.

## File dan invariants

- `ui/panels/edge_surface.slint`: latar dan stroke kontur terbuka pada tepi terpasang, termasuk sambungan cekung. `alttab.slint` mencerminkan sisi; `controls_osd.slint` memasangnya di kanan. Isi tetap di-clip.
- `crates/ethra-overlay/src/bridge/{alttab,controls,mod}.rs`: state, interaksi, posisi native dan click-through; window menutupi work area, yang dapat berbeda dari tepi fisik monitor karena AppBar.
- `crates/ethra-overlay/src/bridge/alttab/loader.rs`: satu worker dengan mailbox latest-request memuat window/ikon native; generation dan `is_open` menolak completion lama setelah panel ditutup. Worker dibatalkan dan di-join pada shutdown; pencarian memakai row/Image yang sudah dicache pada UI thread.
- `crates/ethra-win32/src/mouse.rs`: dwell 140 ms disampel timer 16 ms pada thread hook meski kursor diam; TLS melepas timer pada thread pemilik. Cache geometri 250 ms menjaga hook ringan, dan hit region mencakup batas monitor fisik serta bar di work area.
- Pencarian Alt+Tab boleh mengaktifkan HWND; OSD dan panel tertutup mempertahankan nonactivation. Escape/penutupan mengembalikan foreground sebelumnya hanya jika Overlay masih memilikinya. Klik kanan row membuka menu pada release dan membatalkan Peek; klik kiri memilih aplikasi. Koordinat menu mengikuti row saat scroll.
- `crates/ethra-overlay/src/main.rs`: renderer software dipilih untuk menjaga per-pixel alpha setelah resize pada Windows. Slint menjadwalkan redraw mengikuti refresh monitor dan mendukung partial repaint; target 60 fps harus diukur pada build release dan tidak dijamin oleh durasi animasi.
- `crates/ethra-overlay/src/bridge/controls.rs` dan panel `ui/panels/controls_osd.slint`: OSD volume/brightness dan mixer per-app menggunakan icon RGBA serta kontrol volume/mute; perubahan click-through di-sync dengan surface overlay. Alt+Tab mendukung pencarian/filter, same-app, pinned, menu konteks, peek dan thumbnail.
- `src-tauri/src/main.rs` owns `SLINT_OVERLAY_CHILD`; helper cleanup idempoten, mengambil child dari mutex, memeriksa status, menghentikan proses bila masih berjalan, lalu menunggu. Dipanggil pada tray Quit/Restart, console-control, RunEvent Exit.
- `src-tauri/src/commands.rs`: `restore_taskbar_and_exit()` dan `restart_bloom()` menghentikan sidecar sebelum taskbar/AppBar cleanup; native window close masuk melalui jalur restore/exit. Cleanup mencatat kegagalan kill/wait dan tetap meneruskan pemulihan taskbar/AppBar.
- Shutdown call-site coverage telah diaudit dengan CodeGraph pada #005 D4; unit/software gate tidak membuktikan proses native/hook tampil atau berhenti tepat di desktop.
- Flag `--perf-smoke` menjalankan animasi Alt+Tab tanpa hook keyboard/mouse atau aktivasi foreground dan keluar otomatis setelah 30 detik. Mulai #011, mode ini memuat daftar/ikon nyata melalui worker lalu menguji cache pencarian dan transisi berkelanjutan tiap 160 ms. Build release `cc23e3a` memuat sembilan row window nyata dan mencatat 63–65 Slint render fps, exit 0; maximum UI timer gap 76.84 ms bukan waktu frame DWM. Pengukuran historis 62–65 fps memakai panel kosong. Validasi visual dan presentasi DWM tetap pending.
- Setelah perubahan kontur, uji visual Windows untuk posisi kiri/kanan, sambungan, border, monitor/DPI, click-through, menu dan animasi masih pending karena HWND benchmark tidak muncul pada inventaris screenshot.
- Smoke #003 yang masih pending: tampilkan OSD hardware/software; periksa mixer per-app, ikon RGBA dan kontrol mute/volume; Alt+Tab search/pinned/same-app/context menu/peek/thumbnail; click-through; corners/splash; serta Quit/Restart/console/window close dan pemulihan taskbar/AppBar. Jangan melaporkan manual pass tanpa observasi.

## Change log

- [2026-12-15, finalisasi 2026-12-17] [BUGFIX] #011 memperbaiki stationary edge dwell (`b066af6`), fokus native pencarian dan gesture konteks (`054fa58`), lalu memindahkan enumerasi/ikon ke worker terbatas dengan cached search, stale-result guard dan pemulihan fokus (`cc23e3a`). QA software PASS (131 tests, workspace check/Clippy tanpa warning, Tauri check); release dengan sembilan row nyata mencatat 63–65 render fps selama 30 detik. Visual/interaksi dan DWM tetap pending. Lihat [work doc #011](../../2026-12-15-011-overlay-input-performance.md).
- [2026-12-15] [BUGFIX] Hybrid startup mengganti disposal overlay WebView dari `close()` menjadi `destroy()` agar `CloseRequested` handler tidak menganggap pergantian ke sidecar Slint sebagai Quit. QA check/Clippy PASS; hybrid smoke membuktikan Bloom+sidecar hidup dan Ctrl+C mengembalikan taskbar. Visual/interaksi Overlay tetap pending (#010).
- [2026-12-14] [UI_POLISH] Kontur bersama pada panel Alt+Tab dan controls, border sisi terpasang dibuka; QA statis PASS. Verifikasi visual dan 60 fps belum dilakukan (`f21a574`, plan #004).
- [2026-12-14] [UI_POLISH] Tambah mode `--perf-smoke` tanpa hooks; profiling release menunjukkan 62–65 fps hitungan Slint. QA workspace PASS (112 tes); validasi visual dan DWM tetap pending (`a72be3a`, plan #004).
- [2026-12-14] [UI_POLISH] Mode `--perf-smoke` keluar otomatis setelah 30 detik agar pengukuran tak memerlukan penutupan proses manual; build release lulus (plan #004).
- [2026-12-14] [REFACTOR] #005 mempertahankan `ethra-overlay` sebagai sidecar produksi Tauri dan menghentikan/menunggu child pada tray/command Quit/Restart, console-control, window close dan Exit fallback. QA software PASS; smoke visual/runtime Windows masih pending (`9876b97`, [plan #005](../../2026-12-14-005-slint-prerequisites-close.md)).
