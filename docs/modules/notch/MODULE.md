# Modul Notch Slint

## Ringkasan dan batas modul

Notch berjalan sebagai window Slint `main` pada `ethra-app`. Modul ini mengelola surface idle ringkas bergaya Alt+Tab berukuran 280×56 dan panel tab Notifications, Control, Media, Calendar, serta Shelf. Window memakai Winit dan integrasi Win32/AppBar; perubahan ini hanya mengubah layout dan geometri Notch.

## Kontrak publik

- **Tauri IPC:** tidak ada. Host Slint memanggil Rust secara langsung.
- **Tauri Events:** tidak ada event baru dari perubahan visual ini.
- **Settings:** tidak ada key baru. Pengaturan Notch yang ada tetap didefinisikan di `SETTINGS.md`.
- **Kontrak hover internal:** Slint `hover-changed(bool)` dan property `hover-active`; callback native mengubah geometri dan status visualizer Media.

## File inventory

| File | Peran |
|---|---|
| `crates/ethra-app/src/notch.rs` | Startup positioning, geometri/morph native, tab, notifikasi, Media, Calendar, Shelf. |
| `ui/windows/notch.slint` | Surface idle Alt+Tab-style, tab aktif, hover state, dan panel terpilih. |
| `ui/panels/notification_panel.slint` | Konten notifikasi dan gaya baris/header memakai `EthraTheme`. |
| `ui/theme/tokens.slint` | Warna surface, selected, grup, dan teks bersama Alt+Tab. |
| `ui/panels/alttab.slint` | Referensi visual/easing untuk morph dan hover. |

## Fungsi penting dan gotchas

- Window diposisikan ulang 100 ms setelah show agar posisi awal tidak tertahan di tengah layar oleh setup Winit.
- Ukuran target: idle 280×56 dengan radius 14 px; panel biasa 460×220; Calendar 460×560. Tween Slint timer berjalan 220 ms dan menjaga center horizontal serta edge top/bottom.
- Geometri terbuka saat hover atau pin. Media visualizer harus mengikuti `expanded || hover_active`; jangan hanya mengecek state pin.
- Pointer leave memakai grace period 140 ms; pointer yang masih di dalam union current rect dan target-open rect menjaga panel terbuka. Ini menghindari flicker saat pointer melintasi tab selama native window berubah ukuran.
- Pin melalui tombol `+` mempertahankan panel terbuka setelah pointer keluar; tombol `×` melepas pin. Pointer leave menutup panel hanya setelah grace period berakhir dan pointer di luar union rect.
- Badge unread dan tanggal/jam tampil pada surface idle ringkas 280×56. Tab hanya menampilkan teks pada tab aktif.
- Reproducer smoke manual: `cargo run --locked -p ethra-app -- --notch`; sweep pointer dari idle ke semua tab lalu keluar, lalu uji return-within-grace, pin `+`/`×`, Media, Calendar dan Shelf.
- Smoke pointer manual Windows masih pending; periksa posisi startup, hover in/out, Media hover/pin, Calendar/Shelf, monitor top/bottom, dan interaksi pin.
- Jalur shutdown/AppBar dan pemulihan taskbar tidak diubah.

## Change log

- `[2026-12-17] [UI_POLISH]` Redesain idle dan panel hover sesuai referensi, plus posisi startup top-center dan morph native. Checkpoint `d173651`, `be6ee0d`; QA software PASS. Smoke visual manual pending.
- `[2026-12-17] [BUGFIX + UI_POLISH]` Idle shell 280×56/radius 14; hover leave grace 140 ms memeriksa union rect current+target dan mempertahankan pin `+`/`×`. QA software PASS; sweep pointer manual pending. Checkpoint `c70ef6e`, `351b2fa`.
