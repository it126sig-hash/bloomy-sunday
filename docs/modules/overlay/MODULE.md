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
- `crates/ethra-win32/src/mouse.rs`: dwell 140 ms disampel timer 16 ms pada thread hook meski kursor diam; TLS melepas timer pada thread pemilik. Cache geometri 250 ms menjaga hook ringan, dan hit region hanya mencakup area `AltTabEdgeBar` di tepi `work` area (`3×84` idle, `6×120` saat hovered).
- Pencarian Alt+Tab boleh mengaktifkan HWND; OSD dan panel tertutup mempertahankan nonactivation. Escape/penutupan mengembalikan foreground sebelumnya hanya jika Overlay masih memilikinya. Klik kanan row membuka menu pada release dan membatalkan Peek; klik kiri memilih aplikasi. Koordinat menu mengikuti row saat scroll.
- `crates/ethra-overlay/src/main.rs`: default renderer FemtoVG-WGPU/Direct3D dipilih setelah user mengonfirmasi animasi lebih halus. Bila inisialisasi default WGPU gagal tanpa env override, startup fallback ke software. `ETHRA_OVERLAY_RENDERER=software` atau `femtovg-wgpu` memilih renderer secara eksplisit; override tidak diganti otomatis oleh fallback. Dukungan WGPU berada di `crates/ethra-overlay/Cargo.toml` dan `Cargo.lock`.
- `crates/ethra-overlay/src/bridge/controls.rs` dan panel `ui/panels/controls_osd.slint`: OSD volume/brightness dan mixer per-app menggunakan icon RGBA serta kontrol volume/mute; perubahan click-through di-sync dengan surface overlay. Alt+Tab mendukung pencarian/filter, same-app, pinned, menu konteks, peek dan thumbnail.
- `src-tauri/src/main.rs` owns `SLINT_OVERLAY_CHILD`; helper cleanup idempoten, mengambil child dari mutex, memeriksa status, menghentikan proses bila masih berjalan, lalu menunggu. Dipanggil pada tray Quit/Restart, console-control, RunEvent Exit.
- `src-tauri/src/commands.rs`: `restore_taskbar_and_exit()` dan `restart_bloom()` menghentikan sidecar sebelum taskbar/AppBar cleanup; native window close masuk melalui jalur restore/exit. Cleanup mencatat kegagalan kill/wait dan tetap meneruskan pemulihan taskbar/AppBar.
- Shutdown call-site coverage telah diaudit dengan CodeGraph pada #005 D4; unit/software gate tidak membuktikan proses native/hook tampil atau berhenti tepat di desktop.
- Flag `--perf-smoke` menjalankan animasi Alt+Tab tanpa hook keyboard/mouse atau aktivasi foreground dan keluar otomatis setelah 30 detik. Mulai #011, mode ini memuat daftar/ikon nyata melalui worker lalu menguji cache pencarian dan transisi berkelanjutan tiap 160 ms. Build release software `cc23e3a` memuat sembilan row window nyata dan mencatat 63–65 Slint render fps, exit 0; maximum UI timer gap 76.84 ms bukan waktu frame DWM. Pengukuran historis 62–65 fps memakai panel kosong. User kemudian mengonfirmasi WGPU lebih halus; present-rate DWM tepat belum diukur.
- Uji manual user 2026-12-17 PASS untuk physical edge trigger, pencarian, menu klik kanan, dan kelancaran animasi dev hybrid dengan WGPU. Transparansi tidak dilaporkan bermasalah. Posisi kiri/kanan lintas monitor/DPI, detail kontur, dan exact DWM cadence masih membutuhkan verifikasi tersendiri.
- User mengonfirmasi PASS pada 2026-12-17 untuk kelompok smoke #003: visual/interaksi Overlay, Quit/Restart dan pemulihan taskbar/AppBar, serta tray dan domain native (Dock Extras, audio, brightness, thumbnail, Wi-Fi/Bluetooth, Shelf/OLE/WebView2/live HWND). Ini adalah konfirmasi manual user; exact DWM present-rate belum diukur dan tetap terpisah sebagai polish #004.

## Ikon Alt+Tab sejak #046

`bridge/alttab/loader.rs` memakai identitas profil dari `dock_windows.rs` dan ikon dari `icon.rs`. Chrome memakai ikon executable polos dan satu avatar dengan warna cadangan stabil. Ikon PWA terpisah berdasarkan identitas aplikasi dan jendela. Tidak ada perubahan IPC, event atau pengaturan.

## Change log

- [2026-12-22] [BUGFIX] #046 Selaraskan ikon Chrome dan PWA dengan dock (`e4d9c08`).

- [2026-12-19] [BUGFIX] #027 membatasi hit region `in_edge_band()` di `crates/ethra-win32/src/mouse.rs` agar tepat sesuai `AltTabEdgeBar` di `ui/panels/alttab.slint` (`3×84` idle, `6×120` hovered) pada tepi `work` area (`visual_edge`), sehingga Alt+Tab hanya terbuka saat kursor hover di atas trigger bar. QA (`bloom-qa`) PASS.

- [2026-12-18] [UI_POLISH] #023 menambahkan properti `bg: EthraTheme.surface-bg` pada `ui/panels/edge_surface.slint`, meneruskan `bg: EthraTheme.notch-bg` pada `AltTabPanel` di `ui/panels/alttab.slint` agar senada dengan Notch, dan menghapus label `ETHRA` pada kolom search. QA software (`cargo check --workspace --locked`, `cargo clippy --locked -p ethra-overlay --all-targets`, `git diff --check`) PASS.

- [2026-12-17] [PERFORMANCE] Setelah kandidat renderer `092dd4a` lulus uji visual user, `9e940ca` menjadikan FemtoVG-WGPU/Direct3D default dengan fallback software untuk kegagalan inisialisasi tanpa override. Pilihan renderer eksplisit tetap tersedia. QA check/Clippy, build debug/release dan audit ulang PASS; kelancaran visual PASS dari user, exact cadence DWM belum diukur.
- [2026-12-15, finalisasi 2026-12-17] [BUGFIX] #011 memperbaiki stationary edge dwell (`b066af6`), fokus native pencarian dan gesture konteks (`054fa58`), lalu memindahkan enumerasi/ikon ke worker terbatas dengan cached search, stale-result guard dan pemulihan fokus (`cc23e3a`). QA software PASS (131 tests, workspace check/Clippy tanpa warning, Tauri check); release dengan sembilan row nyata mencatat 63–65 render fps selama 30 detik. Manual edge/search/menu PASS; uji WGPU (`092dd4a`) dikonfirmasi lebih halus oleh user, lalu menjadi default produksi dengan fallback software. Check/Clippy serta build debug/release dan QA ulang PASS; cadence DWM belum diukur. Lihat [work doc #011](../../2026-12-15-011-overlay-input-performance.md).
- [2026-12-15] [BUGFIX] Hybrid startup mengganti disposal overlay WebView dari `close()` menjadi `destroy()` agar `CloseRequested` handler tidak menganggap pergantian ke sidecar Slint sebagai Quit. QA check/Clippy PASS; hybrid smoke membuktikan Bloom+sidecar hidup dan Ctrl+C mengembalikan taskbar. Visual/interaksi Overlay tetap pending (#010).
- [2026-12-14] [UI_POLISH] Kontur bersama pada panel Alt+Tab dan controls, border sisi terpasang dibuka; QA statis PASS. Verifikasi visual dan 60 fps belum dilakukan (`f21a574`, plan #004).
- [2026-12-14] [UI_POLISH] Tambah mode `--perf-smoke` tanpa hooks; profiling release menunjukkan 62–65 fps hitungan Slint. QA workspace PASS (112 tes); validasi visual dan DWM tetap pending (`a72be3a`, plan #004).
- [2026-12-14] [UI_POLISH] Mode `--perf-smoke` keluar otomatis setelah 30 detik agar pengukuran tak memerlukan penutupan proses manual; build release lulus (plan #004).
- [2026-12-14] [REFACTOR] #005 mempertahankan `ethra-overlay` sebagai sidecar produksi Tauri dan menghentikan/menunggu child pada tray/command Quit/Restart, console-control, window close dan Exit fallback. QA software PASS; smoke visual/runtime Windows masih pending (`9876b97`, [plan #005](../../2026-12-14-005-slint-prerequisites-close.md)).
