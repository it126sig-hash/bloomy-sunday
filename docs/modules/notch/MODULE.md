# Modul Notch Slint

## Ringkasan dan batas modul

Notch berjalan sebagai window Slint `main` pada `ethra-app`. Modul ini mengelola kapsul idle dan panel tab Notifications, Control, Media, Calendar, serta Shelf. Window memakai Winit dan integrasi Win32/AppBar; perubahan ini hanya mengubah layout dan geometri Notch.

## Kontrak publik

- **Tauri IPC:** tidak ada. Host Slint memanggil Rust secara langsung.
- **Tauri Events:** tidak ada event baru dari perubahan visual ini.
- **Settings:** tidak ada key baru. Pengaturan Notch yang ada tetap didefinisikan di `SETTINGS.md`.
- **Kontrak hover internal:** Slint `hover-changed(bool)` dan property `hover-active`; callback native mengubah geometri dan status visualizer Media.

## File inventory

| File | Peran |
|---|---|
| `crates/ethra-app/src/notch.rs` | Startup positioning, geometri/morph native, tab, notifikasi, Media, Calendar, Shelf. |
| `ui/windows/notch.slint` | Pill idle, tab aktif, hover state, dan panel terpilih. |
| `ui/panels/notification_panel.slint` | Konten notifikasi dan gaya baris/header memakai `EthraTheme`. |
| `ui/theme/tokens.slint` | Warna surface, selected, grup, dan teks bersama Alt+Tab. |
| `ui/panels/alttab.slint` | Referensi visual/easing untuk morph dan hover. |

## Fungsi penting dan gotchas

- Window diposisikan ulang 100 ms setelah show agar posisi awal tidak tertahan di tengah layar oleh setup Winit.
- Ukuran target: idle 200×40; panel biasa 460×220; Calendar 460×560. Tween Slint timer berjalan 220 ms dan menjaga center horizontal serta edge top/bottom.
- Geometri terbuka saat hover atau pin. Media visualizer harus mengikuti `expanded || hover_active`; jangan hanya mengecek state pin.
- Badge unread dan tanggal/jam tampil pada kapsul idle. Tab hanya menampilkan teks pada tab aktif.
- Smoke manual Windows masih perlu memeriksa hover in/out, posisi startup, Media hover/pin, Calendar/Shelf, monitor top/bottom, dan interaksi plus.
- Jalur shutdown/AppBar dan pemulihan taskbar tidak diubah.

## Change log

- `[2026-12-17] [UI_POLISH]` Redesain idle dan panel hover sesuai referensi, plus posisi startup top-center dan morph native. Checkpoint `d173651`, `be6ee0d`; QA software PASS. Smoke visual manual pending.
