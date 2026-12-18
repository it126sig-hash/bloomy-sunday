# Modul Notch Slint

## Ringkasan dan batas modul

Notch berjalan sebagai window Slint `main` pada `ethra-app`. Modul ini mengelola surface idle ringkas bergaya Alt+Tab berukuran 280×56 dan panel tab Notifications, Control, Media, Calendar, serta Shelf. Window memakai Winit dan integrasi Win32/AppBar. Perubahan #017 menyempurnakan state interaksi, indikator idle, kontrol Media, Calendar, dan sinkronisasi morph tanpa mengubah kontrak integrasi.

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
- Ukuran target: idle 280×56 dengan bahu atas Bézier yang melebar ke luar dan permukaan menutup sampai tepi layar; panel Media 460×360; Calendar 560×400. Panel Calendar menempatkan grid 21 px di kiri dan agenda/tanggal merah/TODO pada kolom kanan.
- Geometri terbuka saat hover atau fokus klik. Media visualizer harus mengikuti `expanded || hover_active`; jangan hanya mengecek state fokus.
- Klik shell/tab mengunci fokus sehingga pointer leave tidak menutup panel; klik luar melepas fokus dan memulai collapse tanpa mengonsumsi klik aplikasi di bawah. Hover-only memakai grace period 140 ms dan pemeriksaan union rect current/target agar pointer dapat berpindah ke tab saat morph berlangsung.
- Klik shell/tab mengunci panel hingga klik luar; tombol `×` menutup panel yang terkunci. Tombol `+` tidak ditampilkan. Satu timer native menjadi penggerak geometri; transisi smoothstep 220 ms dan visibility/fade konten mengikuti progres morph yang sama.
- Saat idle, tab dan ikon tab tidak ditampilkan. Surface menunjukkan tanggal/jam dan indikator bell/media/Shelf dalam satu kelompok rapat dan sejajar; bell unread memakai dot merah, pulse media muncul saat playback, serta ikon Shelf hanya ketika ada isinya. Tab aktif saja menampilkan label; jarak navigasi tab dipadatkan.
- Media berukuran 460×360 dengan selector sesi horizontal-scroll, seek, previous/play-pause/next, dan visualizer. Snapshot idle diperbarui tiap 3 detik untuk status playback.
- Calendar berukuran 560×400 dengan grid ringkas di kiri dan daftar tanggal merah/TODO yang bisa digulir di kolom agenda kanan.
- Reproducer manual: `cargo run --locked -p ethra-app -- --notch`; uji posisi top-center, hover-only leave, klik shell/tab dan pointer leave, klik luar, indikator idle, `×`, Media dengan beberapa sumber aktif, Calendar, serta Shelf.
- QA software #017 PASS. Smoke visual menampilkan kontrol Media dan Calendar dua kolom, tetapi hover-only leave, state fokus/klik luar, indikator dan kontur idle, serta pemilihan lebih dari satu sumber audio belum diverifikasi manual dan tetap pending.
- Jalur shutdown/AppBar dan pemulihan taskbar tidak diubah.

## Change log

- `[2026-12-17] [UI_POLISH]` Redesain idle dan panel hover sesuai referensi, plus posisi startup top-center dan morph native. Checkpoint `d173651`, `be6ee0d`; QA software PASS. Smoke visual manual pending.
- `[2026-12-17] [BUGFIX + UI_POLISH]` Idle shell 280×56/radius 14; hover leave grace 140 ms memeriksa union rect current+target dan mempertahankan pin `+`/`×`. QA software PASS; sweep pointer manual pending. Checkpoint `c70ef6e`, `351b2fa`.
- `[2026-12-18] [BUGFIX + UI_POLISH]` #017 menambah fokus klik/click-outside, indikator idle, panel Media 460×360 dengan kontrol dan selector scroll, Calendar 560×400 dua kolom, serta sinkronisasi morph native/UI 220 ms. QA software PASS; smoke visual terbatas, checklist pointer/idle/multi-source manual masih pending. Checkpoint `585cc85`, `4e87515`, `204caad`, `5542353`, `1a473c2`.
- `[2026-12-18] [UI_POLISH]` #018 merapatkan dan menyelaraskan tanggal/ikon idle, menyembunyikan slot tab dan tombol `+`, mempertahankan tombol tutup hanya saat panel fokus, serta mengganti bahu shell dengan kurva Bézier dan overdraw 1 px ke atas. `cargo check` dan diff-check PASS; verifikasi bentuk aktual di Windows masih perlu dilakukan.
