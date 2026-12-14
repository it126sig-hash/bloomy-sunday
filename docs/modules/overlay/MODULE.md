# Overlay

## Ringkasan dan batas

Overlay legacy memakai webview Tauri `overlay` (`src/Overlay.tsx`); hybrid Slint menggunakan sidecar `ethra-overlay` dan `ui/windows/overlay.slint` untuk Alt+Tab, controls OSD, screen corners dan splash. Host Tauri dan backend Win32 tetap dipakai selama migrasi.

## Kontrak

- Alt+Tab Slint memakai `ShellEvent`/`AltTabEvent` dari hook Win32 yang diteruskan bridge (`open`, `cycle`, `confirm`, `close`, `edge hover`); panel Slint tidak menambah IPC Tauri. Overlay legacy memakai IPC/event Tauri yang dipetakan pada [inventaris](../../code-inventory.md).
- Settings yang relevan meliputi `bloom-alttab-position`, `bloom-alttab-enabled`, `bloom-alttab-edge-trigger`, `bloom-overlay-display` dan `bloom-corners-*`; bentuk dan default resmi ada di [SETTINGS.md](../../../SETTINGS.md). Perubahan #004 tidak mengubah key atau kontrak.

## File dan invariants

- `ui/panels/edge_surface.slint`: latar dan stroke kontur terbuka pada tepi terpasang, termasuk sambungan cekung. `alttab.slint` mencerminkan sisi; `controls_osd.slint` memasangnya di kanan. Isi tetap di-clip.
- `crates/ethra-overlay/src/bridge/{alttab,controls,mod}.rs`: state, interaksi, posisi native dan click-through; window menutupi work area, yang dapat berbeda dari tepi fisik monitor karena AppBar.
- `crates/ethra-overlay/src/main.rs`: renderer software dipilih untuk menjaga per-pixel alpha setelah resize pada Windows. Slint menjadwalkan redraw mengikuti refresh monitor dan mendukung partial repaint; target 60 fps harus diukur pada build release dan tidak dijamin oleh durasi animasi.
- Setelah perubahan kontur, uji visual Windows untuk posisi kiri/kanan, sambungan, border, monitor/DPI, click-through, menu dan animasi masih pending.

## Change log

- [2026-12-14] [UI_POLISH] Kontur bersama pada panel Alt+Tab dan controls, border sisi terpasang dibuka; QA statis PASS. Verifikasi visual dan 60 fps belum dilakukan (`f21a574`, plan #004).
