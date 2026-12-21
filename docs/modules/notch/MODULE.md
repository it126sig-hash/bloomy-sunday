# Modul Notch Slint

## Ringkasan dan batas modul

Notch berjalan sebagai window Slint `main` pada `ethra-app`. Modul ini mengelola surface idle berukuran 254×44 dan panel tab Notifications, Control, Media, Calendar, serta Shelf. Window memakai Winit dan integrasi Win32/AppBar. Shell idle #019 memakai kontur hitam ringkas sesuai referensi tanpa mengubah kontrak integrasi.

## Kontrak publik

- **Tauri IPC:** tidak ada. Host Slint memanggil Rust secara langsung.
- **Tauri Events:** tidak ada event baru dari perubahan visual ini.
- **Settings:** tidak ada key baru. Pengaturan Notch yang ada tetap didefinisikan di `SETTINGS.md`.
- **Kontrak hover internal:** Slint `hover-changed(bool)` dan property `hover-active`; callback native mengubah geometri dan status visualizer Media. Property `shell-open-progress` mengikuti morph native (0 idle, 1 terbuka), terpisah dari `panel-content-opacity` untuk isi panel.

## File inventory

- [Inventaris #042](../../code-inventory.md) memetakan modul pratinjau, daya, pemantau perangkat dan slider. Semuanya berjalan dalam host Slint tanpa perubahan IPC Tauri atau pengaturan.

| File | Peran |
|---|---|
| `crates/ethra-app/src/notch.rs` | Startup positioning, geometri/morph native, tab, notifikasi, Media, Calendar, Shelf. |
| `ui/windows/notch.slint` | Surface idle Alt+Tab-style, tab aktif, hover state, dan panel terpilih. |
| `ui/panels/notification_panel.slint` | Konten notifikasi dan gaya baris/header memakai `EthraTheme`. |
| `ui/theme/tokens.slint` | Warna surface, selected, grup, dan teks bersama Alt+Tab. |
| `ui/panels/alttab.slint` | Referensi visual/easing untuk morph dan hover. |

## Fungsi penting dan gotchas

- `sync_preview` mengganti pesan selama tiga detik, melewati riwayat awal dan membatalkan pratinjau saat panel digunakan. Status sistem tidak masuk ke daftar notifikasi Windows.
- `PowerWatcher` mendeteksi transisi AC, baterai ≤10% saat dicabut dan 100%. `DeviceMonitors` menunggu enumerasi awal dan berhenti saat loop berakhir.
- `LevelTrack` memanggil `set-volume` dan `set-brightness`. Worker menyaring hasil lama berdasarkan revisi masing-masing slider. Gunakan struktur bertipe untuk parameter WMI karena serializer menolak peta.

- #040: listener memakai permission paket `Ethra.Desktop`. Notch meminta izin saat tombol Allow ditekan dan memakai polling snapshot bila callback gagal didaftarkan. Style tool window tetap diperiksa saat Notch aktif.

- OLE initialization (`OleInitialize(None)`) wajib dipanggil di awal fungsi `main()` agar fungsionalitas OLE drag-and-drop shelf dapat berjalan normal.
- Pendaftaran ulang `replace_notch_drop_target` dilakukan dalam `startup_position_timer` (100ms) untuk mengamankan child HWND post-event-loop.
- Fitur auto-hide notch dikendalikan oleh mode visibilitas `NotchVisibilityMode` (`smart`/`peek`/`always`), fungsi `is_notch_overlapped_by_other_window`, serta `visibility_timer` berkala 250ms dan indikator trigger mouse hover `160×14 px`.

- Ukuran target: window idle 254×44 dengan badan hitam sekitar 30 px yang menempel tepi atas, menyempit ke bawah dan memberi ruang bayangan; panel Media 460×360; Calendar 560×400. Panel Calendar menempatkan grid 21 px di kiri dan agenda/tanggal merah/TODO pada kolom kanan.
- Geometri terbuka saat hover atau fokus klik. Media visualizer harus mengikuti `expanded || hover_active`; jangan hanya mengecek state fokus.
- Klik shell/tab mengunci fokus sehingga pointer leave tidak menutup panel; klik luar melepas fokus dan memulai collapse tanpa mengonsumsi klik aplikasi di bawah. Hover-only memakai grace period 140 ms dan pemeriksaan union rect current/target agar pointer dapat berpindah ke tab saat morph berlangsung.
- Klik shell/tab mengunci panel hingga klik luar; tombol `×` menutup panel yang terkunci. Tombol `+` tidak ditampilkan. Satu timer native menggerakkan geometri smoothstep 220 ms. `shell-open-progress` mengatur fade kontur/header; `panel-content-opacity` mengatur fade isi panel dan dapat diulang saat berganti tab terbuka. Jangan memakai opacity isi untuk shell karena bentuk idle akan muncul sesaat saat tab berganti.
- Saat idle, tab dan ikon tab tidak ditampilkan. Surface menunjukkan indikator ring/media/Shelf dan chevron magenta di kiri tanggal/jam putih tebal, serta lonceng dengan angka unread merah aktual di kanan (dibatasi `99+`). Pulse media hanya muncul saat playback, ikon Shelf hanya ketika berisi. Tab aktif saja menampilkan label.
- Elemen idle berada pada slot vertikal 30 px yang sama. Surface panel terbuka berupa persegi panjang dengan radius 20 px. Ikon Control yang tidak aktif digambar dengan tiga garis Slint berwarna `text-muted` agar tidak bergantung pada glyph font.
- Scroll roda mouse di atas tombol tab saat panel terkunci memilih tab berikutnya (turun) atau sebelumnya (naik), berputar antara Shelf dan Notifications. Jeda 180 ms membatasi satu perpindahan per gerakan; jalur pemilihan memakai callback `select-tab` yang sama dengan klik.
- Media berukuran 460×360 dengan selector sesi horizontal-scroll, seek, previous/play-pause/next, dan visualizer. Snapshot idle diperbarui tiap 3 detik untuk status playback.
- Calendar berukuran 560×400 dengan grid ringkas di kiri dan daftar tanggal merah/TODO yang bisa digulir di kolom agenda kanan.
- Reproducer manual: `cargo run --locked -p ethra-app -- --notch`; uji posisi top-center, hover-only leave, klik shell/tab dan pointer leave, klik luar, indikator idle, `×`, Media dengan beberapa sumber aktif, Calendar, serta Shelf.
- QA software #019 PASS (41 tes); smoke Windows dengan APPDATA fixture memperlihatkan idle, Control, Media, Calendar, perpindahan tab terbuka, dan klik luar/collapse. Badge unread positif, skala DPI lain, serta pemilihan lebih dari satu sumber audio aktif belum diverifikasi manual.
- Jalur shutdown/AppBar dan pemulihan taskbar tidak diubah.

## Change log

- [2026-12-21] #044 — Pratinjau Slint memakai ikon daya, Bluetooth atau lonceng, cincin persentase, dan garis merah untuk peringatan ≤10% tanpa AC. PreviewLine menggeser baris yang terlalu lebar mengikuti waktu aktual dari notch_preview.rs. Durasi 3–12 detik. QA dan render sintetis lulus.

- [2026-12-21] [BUGFIX + FEATURE + UI_POLISH] [#042](../../2026-12-21-042-notch.md) — kartu terpisah, pemulihan topmost, pratinjau pesan dan perangkat, sinkronisasi slider. QA PASS hingga `077083f`.

- `[2026-12-17] [UI_POLISH]` Redesain idle dan panel hover sesuai referensi, plus posisi startup top-center dan morph native. Checkpoint `d173651`, `be6ee0d`; QA software PASS. Smoke visual manual pending.
- `[2026-12-17] [BUGFIX + UI_POLISH]` Idle shell 280×56/radius 14; hover leave grace 140 ms memeriksa union rect current+target dan mempertahankan pin `+`/`×`. QA software PASS; sweep pointer manual pending. Checkpoint `c70ef6e`, `351b2fa`.
- `[2026-12-18] [BUGFIX + UI_POLISH]` #017 menambah fokus klik/click-outside, indikator idle, panel Media 460×360 dengan kontrol dan selector scroll, Calendar 560×400 dua kolom, serta sinkronisasi morph native/UI 220 ms. QA software PASS; smoke visual terbatas, checklist pointer/idle/multi-source manual masih pending. Checkpoint `585cc85`, `4e87515`, `204caad`, `5542353`, `1a473c2`.
- `[2026-12-18] [UI_POLISH]` #018 merapatkan dan menyelaraskan tanggal/ikon idle, menyembunyikan slot tab dan tombol `+`, mempertahankan tombol tutup hanya saat panel fokus, serta mengganti bahu shell dengan kurva Bézier dan overdraw 1 px ke atas. `cargo check` dan diff-check PASS; verifikasi bentuk aktual di Windows masih perlu dilakukan.
- `[2026-12-18] [BUGFIX + UI_POLISH]` #019 menyamakan idle ke 254×44 dengan badan hitam, bayangan, indikator kiri dan badge angka; progres shell dipisah dari opacity isi agar tab terbuka tidak memunculkan idle. QA check/Clippy/41 tes dan smoke Windows utama PASS; badge unread positif/DPI lain pending. Checkpoint `f7bcfeb`, `d509833`, `6790b2e`, `8dcc2af`.
- `[2026-12-18] [BUGFIX + UI_POLISH]` #021 Parity Notch Ethra dengan Bloom: Fase A (23 SVG, Caelestia/EthraTheme tokens, concave ears, pill tab bar, atomic `SetWindowPos` morph `cfdc5a7`), Fase B (global scroll tab, `ethra-win32::system_metrics`, `control_panel.slint` `2f86c58`), Fase C (Windows notifications capture, Action Center, WS_EX_NOACTIVATE bypass, polling, `notification_panel.slint` `96af9d0`), Fase D (Shelf auto-expand drag-in/out, clipboard, multi-select, `shelf_panel.slint` `284590a`), Fase E (media vinyl 2-kolom & calendar compact `c502b94`), Fase 3B (`MediaCommand::Stop` + worker join `afa0f9b`), dan Fase 4 dokumentasi penuh (`COMPLETED`).
- `[2026-12-18] [BUGFIX + UI_POLISH]` #022 Rapatkan tepi atas `Path` ke `y: -1` (hilangkan jarak 1 px), lebar idle dinamis (`176 px` base + indikator aktif) di `notch.slint` & `notch.rs`, animasi pill label tab + header `clip: true`, serta animasi konten slide+fade 190 ms sesuai arah scroll/tab (`TabSwitchTransition`). QA `PASS` (47/47 tests).
- `[2026-12-18] [FEATURE + BUGFIX]` #024 OLE initialization untuk shelf drop target dan notch auto-hide serta peek/smart visibility. Fase A (`e00e8f6`): `OleInitialize(None)` di `main.rs`, audit drop target, dan re-register `replace_notch_drop_target` berkala 100ms. Fase B (`44fd7a9`): state `notch-hidden`, `notch-bottom`, bar indikator trigger `160×14 px`, `NotchVisibilityMode` (`smart`/`peek`/`always`), `is_notch_overlapped_by_other_window`, dan `visibility_timer` 250ms. QA `PASS`.
- `[2026-12-19] [UI_POLISH + BUGFIX]` #025 Trigger bar statis `112×4 px` (hilangkan goyang + hapus duplikat blok lama), animasi easing hide/show 200 ms (`visibility-progress` + `VisibilityTransition` + close-morph sync), tinggi idle `+5 px` (`49 px`/`35 px`), overlap margin `0` + debounce 2 tick (~500 ms), serta stagger 3-tahap konten hover (`stagger-tabs`, `stagger-actions`, `stagger-body`). QA `PASS` (49/49).
- `[2026-12-19] [BUGFIX]` #026 Perbaiki force close saat auto-hide selesai akibat `RefCell` `BorrowMutError` pada `vis_transition.borrow()` di `morph_timer` (`notch.rs`). QA `PASS` (49/49).
- `[2026-12-19] [BUGFIX]` #027 Hapus `EmbedForSoftwareRenderer` di `crates/ethra-app/build.rs` menjadi `slint_build::compile("../../ui/windows/app.slint")` agar font & SVG kompatibel dengan `femtovg-wgpu`. QA `PASS` (49/49).
