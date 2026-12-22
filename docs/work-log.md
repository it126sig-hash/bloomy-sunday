# Log Pekerjaan & Urutan Plan Bloom

> **Aturan Wajib Agen:**
> 1. Setiap plan pekerjaan baru (tier `LITE` maupun `FULL`) **wajib** memiliki **Tanggal (`YYYY-MM-DD`)** dan **Nomor Urut Plan (`#NNN`)** yang melanjutkan urutan terakhir pada tabel di bawah ini.
> 2. Setiap kali pekerjaan selesai (QA `PASS` atau dokumentasi/konfigurasi selesai), agen **wajib** menambahkan baris catatan di tabel **Daftar Pekerjaan Selesai** dan rincian **Apa Saja yang Dikerjakan** pada dokumen ini (selain work doc `docs/YYYY-MM-DD-NNN-<slug>.md` untuk tier FULL dan `docs/modules/<Modul>/MODULE.md`).

---

## Daftar Pekerjaan & Urutan Plan

| Urutan | Tanggal | Modul / Area | Mode / Tier | Judul Pekerjaan | Status | Work Doc / Referensi | Commit |
|---|---|---|---|---|---|---|---|
| `#047` | 2026-12-22 | Dock dan systray | BUGFIX + FEATURE + UI_POLISH / FULL | Inisialisasi COM, ikon dan tray Windows | COMPLETED, 234 tes | [Laporan](./2026-12-22-047-systray.md) | `178a8c7` sampai `ae804fb` |
| `#048` | 2026-12-22 | Migrasi Slint | REFACTOR + FEATURE / FULL | CI, versi Cargo, updater dan kandidat installer | IN PROGRESS · A–D selesai, E/F tertahan, G parsial | [Laporan](./2026-12-22-048-rust-slint-cutover.md) | Cabang kandidat `ad0f161` sampai `dafdcfc` |
| `#046` | 2026-12-22 | Dock dan overlay | BUGFIX + FEATURE + UI_POLISH / FULL | Avatar Chrome, menu dan tray | COMPLETED, 231 tes | [Laporan](./2026-12-22-046-dock-overlay.md) | `3265e00` sampai `76739d0` |
| `#045` | `2026-12-21` | Ethra installer | `FEATURE` / `LITE` | Satu perintah build installer dengan signing notifikasi | Skrip root memilih sertifikat sesuai manifest, membangun kedua executable dan menjalankan NSIS. | [release checklist](../RELEASE_CHECKLIST.md) | - |
| `#044` | `2026-12-21` | Notch Slint | UI_POLISH / LITE | Ikon, teks berjalan dan batas merah baterai | COMPLETED — QA PASS | [modul](./modules/notch/MODULE.md) | LITE |
| `#043` | `2026-12-21` | Dock Slint dan notch | FEATURE + BUGFIX + UI_POLISH / FULL | Menu, ikon Chrome, urutan aplikasi, panel dan Win+D | COMPLETED — QA PASS, 227 tes | [laporan](./2026-12-21-043-dock.md) | `1f4338d` hingga `3514883` |
| `#042` | `2026-12-21` | Notch Slint | `BUGFIX + FEATURE + UI_POLISH` / `FULL` | Pratinjau notifikasi dan kontrol Windows | `COMPLETED` — QA PASS, 149 tes | [plan #042](../implementation_plan-042-notch.md), [work doc #042](./2026-12-21-042-notch.md) | `077083f` |
| `#040` | `2026-12-21` | Installer / Dock / Notch | `BUGFIX` / `FULL` | Nama Ethra, Task View, dan notifikasi Notch | Upgrade, style HWND, toast sintetis dan 212 tes PASS. Kartu Win+Tab belum teramati. | [plan #040](../implementation_plan-040-ethra-task-view-notifications.md), [work doc #040](./2026-12-21-040-ethra-task-view-notifications.md) | `29195ab` |
| `#041` | `2026-12-21` | Dock Slint | `UI_POLISH` / `LITE` | Hapus tombol close dari Dock | `COMPLETED` — tombol visual dihapus, callback window tetap ada; check PASS | [modul Dock](./modules/dock/MODULE.md) | TBD |
| `#039` | `2026-12-21` | `slint-migration` / packaging | `IN PROGRESS` / `FULL` | Installer Windows Full Slint dan penghapusan React | `Fase B2 PASS` — satu launcher tanpa CMD, Overlay dipaketkan, startup dan uninstall lulus | [plan #039](./2026-12-21-039-slint-installer-cutover-plan.md), [work doc #039](./2026-12-21-039-slint-installer-cutover.md) | `e36b380`, `cd647f9` |
| `#038` | `2026-12-21` | Dock Slint | `FEATURE` / `LITE` | Tombol Windows membuka Start | `COMPLETED` — QA statis PASS; runtime Windows pending | [modul Dock](./modules/dock/MODULE.md) | TBD |
| `#037` | `2026-12-21` | Dock Slint | `FEATURE + BUGFIX` / `FULL` | System Tray dan lonceng Dock | `COMPLETED` — QA statis dan fixture lulus | [Rencana #037](../bugfix_plan-037-dock-system-tray.md), [work doc #037](./2026-12-21-037-dock-system-tray.md) | A `68da0bf`, B di work doc |
| `#036` | `2026-12-21` | Dock Slint | `BUGFIX + UI_POLISH` / `FULL` | Kontur sambungan, animasi panel sistem, dan jam kalender | `COMPLETED` — QA PASS dan fixture WGPU lulus | [Rencana #036](../bugfix_plan-036-dock-panel-morph.md), [work doc #036](./2026-12-21-036-dock-panel-morph.md) | A `c141d3f`, A2 `b470a96`, B `a846901` |
| `#035` | `2026-12-21` | Dock Slint | `FEATURE` / `FULL` | Panel sistem, kalender dan notifikasi Windows | `COMPLETED` — QA PASS, klik langsung di Windows belum diuji | [Rencana #035](../implementation_plan-035-dock-quick-panels.md), [work doc #035](./2026-12-21-035-dock-quick-panels.md) | A `abbf8d1`, B `1970f78`, C `298b2be` |
| `#034` | `2026-12-21` | Dock Slint | BUGFIX / LITE | Perbaiki tanda pada badge pin | COMPLETED · QA PASS | [Modul Dock](./modules/dock/MODULE.md) | Checkpoint LITE |
| `#033` | `2026-12-21` | `dock` / `ethra-app` / `Slint` | `BUGFIX` / `FULL` | Area kerja Dock 40 px dan render kartu thumbnail | `COMPLETED` — QA statis PASS, resize jendela yang sudah maximized memiliki batasan | [plan #033](../bugfix_plan-033-dock-workarea-preview.md), [work doc #033](./2026-12-21-033-dock-workarea-preview.md) | A `9adda72`, B `88551b1`, B2 `1a19417` |
| `#032` | `2026-12-21` | `dock` / `ethra-app` / `Slint` | `BUGFIX + FEATURE + UI_POLISH` / `FULL` | Posisi, lebar dan morph Dock | `COMPLETED` — QA PASS | [plan #032](../bugfix_plan-032-dock-edge-morph.md), [work doc #032](./2026-12-21-032-dock-edge-morph.md) | A `266b5bd`, B `8aa754b`, C `c43f772`, 3B `7c2f843` |
| `#031` | `2026-12-20` | `dock` / `ethra-app` / `Slint` | `FEATURE` / `FULL` | Thumbnail jendela saat hover di Dock | `COMPLETED` 2026-12-21 — QA PASS, uji langsung Windows tertunda | [plan #031](../dock_hover_thumbnails_plan.md), [work doc #031](./2026-12-20-031-dock-hover-thumbnails.md), [modul Dock](./modules/dock/MODULE.md) | A `f13b658`, B `e57f6e9`, B2 `f8eefd0`, C `a7853cb` |
| `#030` | `2026-12-19` | `dock` / `ethra-app` / `Slint` | `BUGFIX + UI_POLISH` / `FULL` | Fix posisi tepi kiri & tampilan kapsul vertikal Dock Ethra | `COMPLETED` — QA PASS (205/205 workspace tests); smoke visual & edge Windows pending | [plan #030](../bugfix_plan.md), [work doc #030](./2026-12-19-030-dock-visual-edge-fix.md), [modul Dock](./modules/dock/MODULE.md) | A `ea0a008`, B `e088ac8` |
| `#029` | `2026-12-19` | `dock` / `ethra-win32` / `ethra-app` | `FEATURE` / `FULL` | AppBar kiri dan takeover taskbar Dock dengan watchdog | `COMPLETED` — QA PASS; normal close, force-kill, mutex conflict memulihkan taskbar visible dan bounds; mode/monitor unsupported fallback | [plan #029](../implementation_plan-029-dock-taskbar-takeover.md), [work doc #029](./2026-12-19-029-dock-taskbar-takeover.md), [modul Dock](./modules/dock/MODULE.md) | A `e87fa41`, B1 `95fb3cf`, B2 `c46ce85`, B3 `635f522`, C `946a0f6` |
| `#028` | `2026-12-19` | `dock` / `slint-migration` | `REFACTOR` / `FULL` | Mulai migrasi Dock Slint mandiri | `IN PROGRESS` — rail vertikal di kiri, data live, aksi dasar lulus gate software dan smoke; takeover taskbar dan parity 5A–5D tersisa | [plan #028](../implementation_plan-028-dock-slint-start.md), [work doc #028](./2026-12-19-028-dock-slint-start.md), [modul Dock](./modules/dock/MODULE.md) | A `cd83806`, B1 `3cc094c`, B2 `95eb072`, C1 `316ecf0`, C2 `6e0147e`, D1a `fc66ed6`, D1b `03cb67c`, D1c `247d976`, D2-D3 `9e2d6eb`, F `2acbeee` |
| `#001` | `2026-12-12` | `docs` / `orchestrator` | `CHORE` / `LITE` | Inventaris kode migrasi Slint, autorun `/bloom-orchestrator`, aturan wajib baca inventaris, log pekerjaan & tanggal+urutan plan | `COMPLETED` | [code-inventory.md](./code-inventory.md) | `docs(orchestrator)` |
| `#003` | `2026-12-12` | `slint-migration` | `REFACTOR` / `FULL` | Menuntaskan prasyarat Slint sebelum Notch | `COMPLETED` — user mengonfirmasi Overlay, lifecycle/taskbar-AppBar, tray dan smoke domain native PASS pada 2026-12-17; lihat work doc | [work doc #003](./2026-12-12-003-slint-prerequisites.md), [CD continuation](./2026-12-13-003-cd-completion.md), [closeout #005](./2026-12-14-005-slint-prerequisites-close.md) | checkpoint historis tercatat di work doc; #013 manual smoke closeout |
| `#004` | `2026-12-14` | `overlay` / `slint-migration` | `UI_POLISH` / `FULL` | Perbaikan visual overlay dan target animasi 60 fps | `PARTIAL` — render Slint 62–65 fps dan QA software PASS; screenshot visual dan DWM pending | [plan #004](./2026-12-14-004-overlay-polish-plan.md), [work doc #004](./2026-12-14-004-overlay-polish.md) | `f21a574`, `89675b5`, `a72be3a`, `4c8289d` |
| `#005` | `2026-12-14` | `slint-migration` / `settings` / `overlay` | `REFACTOR` / `FULL` | Menuntaskan prasyarat Slint #003 sebelum Notch | `COMPLETED` — software/docs dan smoke Windows #003 selesai; lihat work doc #003 | [plan #005](../implementation_plan-005-close-slint-prerequisites.md), [work doc #005](./2026-12-14-005-slint-prerequisites-close.md) | `C6 a71f72a`, `C7 c77c6ea`, `D4 9876b97`, `docs F1 17e62ff`, F2 `7d1f8f8`, F3 checkpoint Orchestrator |
| `#006` | `2026-12-14` | `slint-migration` / `settings` | `BUGFIX` / `LITE` | Perbaiki clipping repeater Settings dan smoke enam tab Windows | `COMPLETED` — Settings smoke PASS; percobaan ulang Overlay/host tidak menghasilkan HWND; sisa smoke native tetap di #003 | [work doc #003](./2026-12-12-003-slint-prerequisites.md) | `b4eb3a3` |
| `#007` | `2026-12-14` | `slint-migration` / `ethra-app` / `ethra-overlay` | `SMOKE` / `LITE` | Jalankan host Slint mandiri tanpa Tauri | `COMPLETED` — Bloom Settings tampil; Overlay perf smoke exit 0, tetapi HWND tidak tertangkap; #003 tetap `PENDING_MANUAL` | [work doc #003](./2026-12-12-003-slint-prerequisites.md) | docs checkpoint |
| `#008` | `2026-12-14` | `slint-migration` / `settings` | `BUGFIX` / `LITE` | Pusatkan toggle vertikal pada baris Settings Slint | `COMPLETED` — `cargo check --locked -p ethra-app` PASS; verifikasi visual setelah build belum dilakukan | [komponen toggle](../ui/components/settings_controls.slint) | menunggu checkpoint |
| `#009` | `2026-12-15` | `slint-migration` / `ethra-overlay` | `REFACTOR` / `FULL` | Diagnosis launch Overlay Slint tanpa window terdeteksi | `COMPLETED` — HWND terlihat/aktif; CUA tidak menginventarisasikannya; #003 tetap `PENDING_MANUAL` | [plan #009](../implementation_plan-009-overlay-launch-diagnosis.md), [work doc #009](./2026-12-15-009-overlay-launch-diagnosis.md) | menunggu checkpoint docs |
| `#010` | `2026-12-15` | `overlay` / `Tauri startup` | `BUGFIX` / `FULL` | Perbaiki startup Overlay Slint hybrid | `COMPLETED` — hybrid hidup dengan sidecar; Bluetooth error hilang; taskbar pulih saat Ctrl+C; smoke visual/domain #003 tetap pending | [plan #010](../implementation_plan-010-hybrid-overlay-startup.md), [work doc #010](./2026-12-15-010-hybrid-overlay-startup.md) | kode `0060fa6`; docs checkpoint |
| `#011` | `2026-12-15` | `overlay` / `input` / `performance` | `BUGFIX` / `FULL` | Perbaiki edge trigger, pencarian, menu konteks dan kelancaran Overlay | `COMPLETED` — QA software dan manual PASS; exact DWM cadence belum diukur sebagai polish #004; #003 selesai | [plan #011](../implementation_plan-011-overlay-input-performance.md), [work doc #011](./2026-12-15-011-overlay-input-performance.md) | A `b066af6`, B `054fa58`, C `cc23e3a`, kandidat `092dd4a`, default WGPU `9e940ca`; docs checkpoint |
| `#012` | `2026-12-17` | `dock` / `slint-migration` | `AUDIT` / `LITE` | Audit kesiapan Dock dengan pemisahan tanpa hybrid | `COMPLETED` — Fase 5 migrasi Dock belum siap; lihat catatan modul | [catatan Dock](./modules/dock/MODULE.md) | docs audit |
| `#013` | `2026-12-17` | `slint-migration` / `overlay` / `native-smoke` | `SMOKE` / `LITE` | Tutup smoke manual prasyarat Slint #003 | `COMPLETED` — user mengonfirmasi tiga kelompok smoke PASS; cadence DWM tetap terpisah di #004 | [work doc #003](./2026-12-12-003-slint-prerequisites.md) | docs closeout |
| `#014` | `2026-12-17` | `slint-migration` / `notch` / `ethra-app` | `REFACTOR` / `FULL` | Implementasikan migrasi Notch Slint tanpa hybrid | `IN PROGRESS` — A–G selesai; H–I tersisa | [plan #014](../implementation_plan.md), [work doc #014](./2026-12-17-014-slint-notch.md) | checkpoint per fase |
| `#015` | `2026-12-17` | `notch` / `Slint` | `UI_POLISH` / `FULL` | Redesign idle Notch dan morph hover sesuai referensi | `COMPLETED` — QA software PASS; smoke visual manual Windows pending | [plan #015](./2026-12-17-015-notch-visual-plan.md), [work doc #015](./2026-12-17-015-notch-visual.md) | `d173651`, `be6ee0d`, `cdc5201` (docs) |
| `#016` | `2026-12-17` | `notch` / `Slint` | `BUGFIX + UI_POLISH` / `FULL` | Stabilkan hover Notch dan sesuaikan shell idle | `COMPLETED` — QA software PASS; smoke pointer manual pending | [plan #016](./2026-12-17-016-notch-hover-shell-plan.md), [work doc #016](./2026-12-17-016-notch-hover-shell.md) | `c70ef6e`, `351b2fa`, `c0edf3a` (docs) |
| `#017` | `2026-12-18` | `notch` / `Slint` | `BUGFIX + UI_POLISH` / `FULL` | Stabilkan interaksi Notch, kontrol media, dan Calendar dua kolom | `COMPLETED` — QA software PASS; smoke visual terbatas; checklist manual pointer/idle/multi-source pending | [plan #017](./2026-12-18-017-notch-interaction-media-calendar-plan.md), [work doc #017](./2026-12-18-017-notch-interaction-media-calendar.md) | A `585cc85`, B `4e87515`, C `204caad`, D `5542353`, E `1a473c2`, QA `1dca8a2`; F2 docs `4b5d3de` |
| `#018` | `2026-12-18` | `notch` / `Slint` | `UI_POLISH` / `LITE` | Rapikan header idle dan kontur tepi Notch | `COMPLETED` — check Slint dan diff-check PASS; pemeriksaan visual Windows pending | [catatan modul Notch](./modules/notch/MODULE.md) | `1aa8568` |
| `#019` | `2026-12-18` | `notch` / `Slint` | `BUGFIX + UI_POLISH` / `FULL` | Sesuaikan bentuk dan isi notch idle dengan referensi | `COMPLETED` — QA software PASS; smoke idle, tab terbuka dan klik luar PASS; badge berisi/DPI lain belum diuji | [plan #019](../bugfix_plan.md), [work doc #019](./2026-12-18-019-notch-idle-reference.md) | A `f7bcfeb`, B `d509833`, 3B `6790b2e` / `8dcc2af`; docs checkpoint |
| `#021` | `2026-12-18` | `notch` / `Slint` | `BUGFIX + UI_POLISH` / `FULL` | Parity Notch Ethra dengan Bloom (Visual, Morph, Notification, Control, Shelf, Media, Calendar) | `COMPLETED` — QA PASS; seluruh Fase A–E selesai; work doc, work log, MODULE, dan code inventory tersinkron | [work doc #021](./2026-12-18-021-notch-bloom-parity.md) | `cfdc5a7`, `2f86c58`, `96af9d0`, `284590a`, `c502b94`, `afa0f9b` |
| `#022` | `2026-12-18` | `notch` / `Slint` | `BUGFIX + UI_POLISH` / `LITE` | Rapatkan tepi atas 1px, kurangi whitespace idle, & haluskan animasi tab/konten | `COMPLETED` — QA `PASS` (`cargo check/clippy/test` 47/47, `git diff --check`) | [catatan modul Notch](./modules/notch/MODULE.md) | `7256ee0` |
| `#024` | `2026-12-18` | `notch` / `Win32` / `Slint` | `FEATURE + BUGFIX` / `FULL` | OLE initialization untuk shelf drop target dan notch auto-hide serta peek/smart visibility | `COMPLETED` — QA PASS (`44fd7a9`); seluruh Fase A–B selesai; work doc, work log, dan module inventory tersinkron | [work doc #024](./2026-12-18-024-notch-shelf-drop-and-autohide.md) | `e00e8f6`, `44fd7a9` |
| `#025` | `2026-12-19` | `notch` / `Slint` | `UI_POLISH + BUGFIX` / `LITE` | Stabilkan trigger bar, tambah easing hide/show, kurangi sensitivitas autohide, idle +5px, & stagger konten | `COMPLETED` — QA `PASS` (`cargo check/clippy/test` 49/49, `git diff --check`) | [catatan modul Notch](./modules/notch/MODULE.md) | `f6edbe0` |
| `#026` | `2026-12-19` | `notch` / `ethra-app` | `BUGFIX` / `LITE` | Perbaiki force close saat auto-hide triggered (`vis_transition` `BorrowMutError`) | `COMPLETED` — QA `PASS` (`cargo check/clippy/test` 49/49, `git diff --check`) | [catatan modul Notch](./modules/notch/MODULE.md) | `10c606a` |
| `#027` | `2026-12-19` | `notch` / `ethra-app` | `BUGFIX` / `LITE` | Hapus `EmbedForSoftwareRenderer` di `ethra-app/build.rs` agar kompatibel dengan `femtovg-wgpu` | `COMPLETED` — QA `PASS` (`cargo check/clippy/test` 49/49, `git diff --check`) | [catatan modul Notch](./modules/notch/MODULE.md) | `checkpoint` |
| `#023` | `2026-12-18` | `notch` / `ethra-app` | `BUGFIX` / `LITE` | Perbaiki force close pindah tab (`BorrowMutError`) & aktifkan `femtovg-wgpu` 60+ fps | `COMPLETED` — QA `PASS` (`cargo check/clippy/test` 47/47, `git diff --check`) | [catatan modul Notch](./modules/notch/MODULE.md) | `checkpoint` |
| `#024` | `2026-12-18` | `notch` / `Win32` / `Slint` | `FEATURE + BUGFIX` / `FULL` | OLE initialization untuk shelf drop target dan notch auto-hide serta peek/smart visibility | `COMPLETED` — QA PASS (`44fd7a9`); seluruh Fase A–B selesai; work doc, work log, dan module inventory tersinkron | [work doc #024](./2026-12-18-024-notch-shelf-drop-and-autohide.md) | `e00e8f6`, `44fd7a9` |
| `#025` | `2026-12-19` | `notch` / `Slint` | `UI_POLISH + BUGFIX` / `LITE` | Stabilkan trigger bar, tambah easing hide/show, kurangi sensitivitas autohide, idle +5px, & stagger konten | `COMPLETED` — QA `PASS` (`cargo check/clippy/test` 49/49, `git diff --check`) | [catatan modul Notch](./modules/notch/MODULE.md) | `f6edbe0` |
| `#026` | `2026-12-19` | `notch` / `ethra-app` | `BUGFIX` / `LITE` | Perbaiki force close saat auto-hide triggered (`vis_transition` `BorrowMutError`) | `COMPLETED` — QA `PASS` (`cargo check/clippy/test` 49/49, `git diff --check`) | [catatan modul Notch](./modules/notch/MODULE.md) | `10c606a` |
| `#027` | `2026-12-19` | `notch` / `ethra-app` | `BUGFIX` / `LITE` | Hapus `EmbedForSoftwareRenderer` di `ethra-app/build.rs` agar kompatibel dengan `femtovg-wgpu` | `COMPLETED` — QA `PASS` (`cargo check/clippy/test` 49/49, `git diff --check`) | [catatan modul Notch](./modules/notch/MODULE.md) | `checkpoint` |
| `#023` | `2026-12-18` | `overlay` / `Slint` | `UI_POLISH` / `LITE` | Ubah background Alt+Tab jadi solid senada Notch & hapus label ETHRA di search | `COMPLETED` — QA `PASS` (`cargo check/clippy`, `git diff --check`) | [catatan modul Overlay](./modules/overlay/MODULE.md) | `checkpoint` |
| `#027` | `2026-12-19` | `overlay` / `Win32` | `BUGFIX` / `LITE` | Batasi hit region edge trigger Alt+Tab hanya di atas trigger bar (`3×84` / `6×120`) | `COMPLETED` — QA `PASS` (`cargo check/clippy/test` 4/4, `git diff --check`) | [catatan modul Overlay](./modules/overlay/MODULE.md) | `checkpoint` |

---

## Rincian Pekerjaan yang Sudah Dikerjakan

### #047 - 2026-12-22 Systray

Worker menyiapkan COM sebelum refresh. Ikon diperkecil ke 16 px dengan area klik 48 px. Klik kanan tombol membuka panel Windows dan klik kiri tetap membuka tray Ethra. Fase 3B memvalidasi ulang panel kosong. QA otomatis lulus, klik langsung belum diuji.

### #048 - 2026-12-22 Migrasi desktop Ethra

QA lokal lulus 247 tes. CI Windows dan instalasi baru, instalasi ulang versi sama serta uninstall kandidat tanpa tanda tangan lulus di GitHub. CodeQL tertahan oleh pengaturan code scanning. Kanal produksi dan upgrade N−1 nyata belum terverifikasi. Izin terbatas pada cabang dan workflow tanpa publikasi. Tauri, React desktop serta seluruh `website/` tetap dipertahankan.

### #046 - 2026-12-22 Dock dan overlay

- Satu avatar Chrome di dock dan Alt+Tab, ikon terpisah untuk PWA, menu bertema Ethra, nama aplikasi fokus dan animasi tekan serta peluncuran.
- Klik kanan tray mencari elemen langsung. Klik pin mencoba aksi bawaan aplikasi tersembunyi berdasarkan path lengkap dan satu ID tray. Close diuji untuk nol, satu dan beberapa jendela.
- QA otomatis lulus. Interaksi desktop belum diuji langsung.


### #043 — 2026-12-21 · Dock dan Win+D

- Menambahkan pemulihan dock dan notch saat Show Desktop, penanda fokus, batas daftar, badge profil Chrome dan ikon PWA.
- Menambahkan menu ikon dan latar, memindahkan pin ke menu serta mendukung seret di dalam grup masing-masing.
- Memisahkan aksi koneksi dan lupa perangkat, menyesuaikan tinggi daftar, merapikan baterai, menyinkronkan slider Windows dan menampilkan libur Indonesia 2026–2027.
- QA otomatis lulus. Uji langsung pada desktop dan perangkat masih diperlukan. Lihat [catatan setiap fase](./2026-12-21-043-dock.md).

### #044 — 2026-12-21 · Pratinjau notch

1. Tambahkan ikon, persentase melingkar dan kontur merah saat peringatan baterai ≤10% tanpa AC.
2. Geser hanya baris yang melampaui lebar, mengikuti waktu aktual pratinjau 3–12 detik.
3. Render sintetis 95%, 8% dan teks panjang lulus. Cargo check, Clippy, 66 tes ethra-app, bun run build dan diff-check lulus.

### `#042` — [2026-12-21] Notifikasi, posisi notch dan kontrol Windows

- Membatasi teks tiap kartu, memulihkan topmost tanpa aktivasi dan menampilkan pesan terbaru dengan animasi tiga detik.
- Memantau daya AC, baterai rendah atau penuh, USB dan Bluetooth saat panel tertutup.
- Menjaga nilai slider terakhir dan membaca ulang volume serta kecerahan Windows. Uji perangkat mengembalikan kedua nilai ke kondisi awal.

### `#041` — `[2026-12-21]` Hapus tombol close dari Dock

- Menghapus tombol `×` hover-only dan ruang layoutnya dari `ui/windows/dock.slint`.
- Mempertahankan callback `close-requested` karena host menggunakannya untuk penutupan window native; tombol close visual tidak lagi tersedia di rail.
- `cargo check --locked -p ethra-app` PASS. Diff-check repo-wide menemukan trailing whitespace yang sudah ada di `dock_hover_thumbnails_plan.md`.

### `#038` — `[2026-12-21]` Tombol Windows membuka Start

- Klik logo Windows pada `ui/windows/dock.slint` mengirim callback ke helper Win32 yang mengirim tombol Windows turun dan naik. Build `cargo check --locked -p ethra-app` dan QA statis lulus. Uji pembukaan menu Start langsung di Windows masih pending.

### `#037` — `[2026-12-21]` System Tray dan lonceng Dock

- Panah rail membuka tab System Tray (ID 5), dengan grid lima kolom dan animasi panel sistem. Worker menyajikan ikon native dan mengirim aksi melalui UI Automation tanpa mengubah style Explorer atau menyuntikkan klik. Lonceng menunda `Win+N` hingga callback input Slint selesai dan memakai jeda minimum 450 ms antarpemanggilan.
- QA statis lulus. Fixture WGPU merender 22 entri contoh dan enumerasi Windows baca-saja memperoleh 22 dari 22 ikon. Aktivasi, menu tray, dan lonceng belum diuji langsung di Windows. Crash yang dilaporkan belum berhasil direproduksi.

### `#036` — `[2026-12-21]` Kontur sambungan, animasi panel sistem, dan jam kalender

- Panel sistem menyatu dengan sisi Dock lewat dua lengkungan 16 px. Animasi mengikuti posisi tombol rail dan tinggi tab, termasuk saat arah berubah. Jam kalender menampilkan waktu lokal dan daftar perangkat memakai ikon vektor.
- Fixture WGPU merender lima tab dengan data contoh. Tepi panel berada di x=0 pada progres 60% dan 100% setelah celah otomatis Slint 9 px diperbaiki. Lebar badan akhir 320 px.
- Build, check, Clippy, 58 tes `ethra-app`, dan pemeriksaan diff lulus. Cakupan tes mencakup pembalikan arah, perubahan ukuran, dan geometri penutupan di margin transparan. Perangkat nyata dan klik langsung belum diuji.

### `#035` — `[2026-12-21]` Panel sistem, kalender dan notifikasi Windows

- Rail membuka panel Wi-Fi, Bluetooth, baterai, Control Center, dan kalender. Jam menampilkan tanggal lokal `DD/MM`. Kalender menyorot hari ini dan menyediakan navigasi bulan. Lonceng memanggil Notification Center Windows (`Win+N`).
- Worker membaca status radio, baterai, power plan, volume, dan brightness. Penyiapan Wi-Fi baru dan pairing Bluetooth memakai Windows Settings. Panel sistem menutup preview jendela saat dibuka. Dock memulihkan AppBar dan taskbar sebelum menunggu worker berhenti.
- QA independen lulus dengan 137 tes. Fixture Windows memverifikasi HWND Dock responsif pada mode `peek` dan pembacaan data perangkat. Klik langsung dan aksi yang mengubah pengaturan Windows belum diuji.

### `#033` — `[2026-12-21]` Area kerja Dock 40 px dan render kartu thumbnail

- Area kerja Windows mengikuti perubahan lebar 40→64→40 px. DWM mengukur bingkai jendela yang baru dimaksimalkan mulai di x=40. Keluar normal dan penghentian paksa memulihkan x=48.
- Clip morph dipisahkan dari isi panel. Fixture WGPU menampilkan kartu bergambar dan ikon cadangan pada progres 1. QA statis PASS.
- Jendela uji yang sudah maximized masih dapat tertahan di x=48 saat lebar menyusut ke 40 px. Memaksimalkan ulang menempelkan bingkai ke x=40. Uji hover langsung berulang masih tertunda. [Log #033](./2026-12-21-033-dock-workarea-preview.md)

### `#032` — `[2026-12-21]` Posisi, lebar dan morph Dock

- Dock menempel ke tepi monitor dan meminta sisa ruang AppBar setelah takeover. Jalur gagal posisi memulihkan taskbar melalui penutupan normal.
- Slider `bloom-dock-width` mengatur lebar 40–64 px logis tanpa restart. Panel thumbnail menyatu dengan Dock dan mengikuti ikon.
- QA PASS. Desktop menunjukkan x=0 pada lebar 48 px. Render Slint dua kartu diuji terpisah. Batas area kerja Explorer dan pengujian tertunda tercatat di [log #032](./2026-12-21-032-dock-edge-morph.md).

### `#031` — `[2026-12-20]` Thumbnail jendela saat hover di Dock

- Worker mengambil gambar tiap HWND dan mengabaikan hasil lama. Panel terpisah di kanan rail menampilkan judul, gambar atau ikon cadangan, dengan animasi 220 ms dan toleransi perpindahan pointer 180 ms.
- QA independen PASS untuk check, build, Clippy, audit CodeGraph dan diff-check. Simulasi Windows memverifikasi fokus tetap, rail 64 px, tampilan dua kartu dan pemetaan klik ke HWND. Tidak ada perubahan IPC, event, setting atau dependensi.
- Mutex Bloom aktif. Verifikasi AppBar produksi, aktivasi jendela nyata, hover cepat dan variasi DPI masih tertunda.

### `#030` — `[2026-12-19]` Fix posisi tepi kiri & tampilan kapsul vertikal Dock Ethra
- **Status:** `COMPLETED` — QA independen `PASS` (`cargo check/clippy/test --locked --workspace`, 205/205 tes lulus, `git diff --check` bersih).
- **Apa saja yang dikerjakan:**
  1. **Fase A (`ea0a008`):** Memperbaiki posisi Dock di `crates/ethra-app/src/dock.rs` dengan `apply_overlay_styles(hwnd)`, `set_position` awal sebelum `show()`, sinkronisasi `PhysicalPosition` + `SetWindowPos(..., SWP_FRAMECHANGED | SWP_NOACTIVATE)`, retry `TimerMode::Repeated` 120 ms sampai 3 tick terverifikasi `GetWindowRect` (maks. 16 percobaan), dan log diagnostik jika `DockAppBar::register_left` mengembalikan `left != monitor.left`.
  2. **Fase B (`e088ac8`):** Mendesain ulang `ui/windows/dock.slint` mengikuti referensi Bloom (gambar 1): rail gelap dengan border kanan `1px`, logo Start 4-kotak biru, kapsul aplikasi membulat (`border-radius: 22px`, tinggi adaptif tanpa binding loop), indikator kiri `EthraTheme.accent` (pill fokus / dot running), garis pemisah pinned vs running (`show-divider`), tombol pin/unpin hover-only, label vertikal Desktop, chevron, kapsul system (Bluetooth/Wi-Fi/Battery/Sliders), jam vertikal (`clock-hour`/`clock-minute` via `GetLocalTime` 15s timer), lonceng notifikasi, dan tombol `×` halus hover-only.
  3. **Fase C (`PASS`):** `bloom-qa` memverifikasi 6/6 SVG valid, invariant safety `#029` utuh, bebas `BorrowMutError`, dan seluruh workspace gate lulus. Smoke visual Windows tetap pending konfirmasi user.

### `#029` — `[2026-12-19]` AppBar kiri dan takeover taskbar Dock
- **Fase A:** Explorer memetakan owner Tauri, mutex `BloomSingleInstance`, AppBar RAII, marker bersama, pemulihan taskbar primer/sekunder, dan watchdog. Plan menahan takeover jika Tauri aktif atau konfigurasi belum didukung; implementasi belum dimulai.
- **Fase B1:** `ethra-win32::appbar::DockAppBar` menambah RAII ABE_LEFT serta reserved bounds; 77 tes Win32 PASS, warning Clippy lama di `audio.rs:143`; checkpoint `95fb3cf`.

### `#028` — `[2026-12-19]` Mulai migrasi Dock Slint mandiri

- Fase A mengunci schema/path pin dan keputusan aplikasi mandiri; checkpoint `cd83806`.
- Fase B membangun `DockWindow` dan dispatch `ethra-app --dock`; smoke native close keluar kode 0 dengan taskbar terlihat. Checkpoint `3cc094c`, `95eb072`.
- Fase C memindahkan identity matching browser/PWA/profile dan penyimpanan pin atomik kompatibel ke `ethra-core`; file rusak ditolak. Checkpoint `316ecf0`, `6e0147e`.
- Fase D menambah grouping HWND, enumerator Dock Win32 berbasis visible/DWM/AUMID, model pin-first, ikon RGBA, refresh worker, serta aksi fokus/launch/pin. Checkpoint `fc66ed6`, `03cb67c`, `247d976`, `9e2d6eb`.
- QA `cargo check --locked --workspace`, `cargo clippy --locked --workspace --all-targets`, `cargo test --locked --workspace`, `git diff --check`: PASS; 51 tes app, 69 core, 76 Win32, Overlay lulus. Dua warning Clippy lama ada pada `ethra-win32/src/audio.rs:143` dan `ethra-app/src/weather.rs:169`.
- Status tetap `IN PROGRESS`: taskbar/AppBar ownership, minimize/cycle, profile/PWA-aware launch, preview/reorder, extras/tray, dan quick panels belum masuk implementasi.
- Fase F mengubah `ui/windows/dock.slint` menjadi rail vertikal dan memosisikan HWND setinggi monitor utama di tepi kiri (`crates/ethra-app/src/dock.rs`). QA independen PASS; check/Clippy dan 51 tes app lulus, smoke Windows menunjukkan Dock rata kiri dan taskbar tetap terlihat. Monitor sekunder/DPI berbeda masih pending. Checkpoint kode `2acbeee`.

### `#027` — `[2026-12-19]` Batasi hit region edge trigger Alt+Tab hanya di atas trigger bar
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. Memperbarui `in_edge_band()` dan `sample_cursor()` di `crates/ethra-win32/src/mouse.rs` dengan konstanta `BAR_WIDTH_IDLE=3`, `BAR_WIDTH_HOVERED=6`, `BAR_HALF_HEIGHT_IDLE=42`, `BAR_HALF_HEIGHT_HOVERED=60` agar hit region tepat sesuai `AltTabEdgeBar` di `ui/panels/alttab.slint` (`3×84` idle, `6×120` hovered) di tepi `work` area (`visual_edge` & `work.y + work.height / 2`), bukan 60% tinggi layar atau tepi fisik monitor yang terpisah dari bar.
  2. Memperbarui unit test menjadi `edge_band_matches_visible_trigger_bar_only` untuk memverifikasi tepi bar idle, batas luar bar, penolakan tepi fisik side AppBar, dan ukuran bar saat hovered.
  3. QA independen (`bloom-qa`) `PASS`: `cargo check --locked -p ethra-win32`, `cargo clippy --locked -p ethra-win32 --all-targets` (0 warning baru di `mouse.rs`), `cargo test --locked -p ethra-win32 mouse::tests` (4/4), dan `git diff --check` lulus.

### `#027` — `[2026-12-19]` Hapus `EmbedForSoftwareRenderer` di `ethra-app/build.rs` agar kompatibel dengan `femtovg-wgpu`
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. Mengubah `crates/ethra-app/build.rs` dari `EmbedResourcesKind::EmbedForSoftwareRenderer` menjadi `slint_build::compile("../../ui/windows/app.slint").unwrap();` (identik dengan `crates/ethra-overlay/build.rs`) agar font dan resource Slint dapat dimuat oleh renderer GPU `femtovg-wgpu`.
  2. QA independen (`bloom-qa`) `PASS`: `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (49/49), dan `git diff --check` lulus.

### `#026` — `[2026-12-19]` Perbaiki force close saat auto-hide triggered (`vis_transition` `BorrowMutError`)
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. Memperbaiki panic `RefCell` `BorrowMutError` di `crates/ethra-app/src/notch.rs` (`morph_timer`): menyalin `vis_anim` dari `*vis_transition.borrow()` ke variabel lokal sebelum `if let` agar temporary `Ref` dilepas sebelum `*vis_transition.borrow_mut() = None` saat transisi hide/show selesai.
  2. QA independen (`bloom-qa`) `PASS`: `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (49/49), audit seluruh `RefCell` borrow di `morph_timer`, dan `git diff --check` lulus.

### `#025` — `[2026-12-19]` Stabilkan trigger bar, tambah easing hide/show, kurangi sensitivitas autohide, idle +5px, & stagger konten
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. Menghapus blok duplikat trigger bar lama dan membuat bar indikator trigger statis `112×4 px` di `ui/windows/notch.slint` agar tidak bergoyang saat Notch hide/hover.
  2. Menambahkan animasi easing 200 ms (`visibility-progress` + `VisibilityTransition` di `crates/ethra-app/src/notch.rs` dan `NotchMorphTransition` saat tutup ke `notch_hidden == true`) untuk transisi hide/show Notch.
  3. Menaikkan tinggi Notch saat idle `+5 px` (`44 px → 49 px` window, `30 px → 35 px` badan notch) dan mengurangi sensitivitas autohide overlap (rect badan notch `35 px` dengan inset horizontal 12 px, `margin = 0`, dan debounce 2 tick berturut-turut / ~500 ms).
  4. Menambahkan animasi staggered reveal 3 tahap pada konten Notch saat hover/expand (`stagger-tabs`, `stagger-actions`, `stagger-body` dari `shell-open-progress`).
  5. QA independen (`bloom-qa`) `PASS`: `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (49/49), dan `git diff --check` lulus.

### `#024` — `[2026-12-18]` OLE initialization untuk shelf drop target dan notch auto-hide serta peek/smart visibility
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. **Fase A (`e00e8f6`)**: Menambahkan inisialisasi `OleInitialize(None)` di awal fungsi `main()` (`crates/ethra-app/src/main.rs`) agar COM/OLE terinisialisasi untuk fungsionalitas drag-and-drop shelf; mengaudit dan mengamankan error child HWND di `replace_notch_drop_target` (`crates/ethra-win32/src/shelf.rs`); serta mendaftarkan ulang `replace_notch_drop_target` dalam `startup_position_timer` setiap 100ms (`crates/ethra-app/src/notch.rs`).
  2. **Fase B (`44fd7a9`)**: Menambahkan state `notch-hidden`, `notch-bottom`, serta bar indikator trigger `160×14 px` (`112->132px`, `4->6px` saat hover) di `ui/windows/notch.slint`; menambahkan pengaturan `NotchVisibilityMode` (`smart`/`peek`/`always`), fungsi `is_notch_overlapped_by_other_window`, dan `visibility_timer` berkala 250ms di `crates/ethra-app/src/notch.rs`.
  3. **Fase 3 QA & Fase 4 Dokumen (`COMPLETED`)**: QA `PASS` (pasca-Fase B, `44fd7a9`), verifikasi inventaris, work log, dan finalisasi work doc `docs/2026-12-18-024-notch-shelf-drop-and-autohide.md`.

### `#023` — `[2026-12-18]` Ubah background Alt+Tab jadi solid senada Notch & hapus label ETHRA di search
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. Menambahkan properti `in property <color> bg: EthraTheme.surface-bg;` pada `EdgeSurface` di `ui/panels/edge_surface.slint` (diterapkan ke `Rectangle.background` dan kedua `Path.fill` ear) agar pemanggil lain seperti `controls_osd.slint` tetap memakai default.
  2. Meneruskan `bg: EthraTheme.notch-bg` pada `EdgeSurface` di `ui/panels/alttab.slint` sehingga background Alt+Tab menjadi solid dan senada dengan Notch.
  3. Menghapus blok `Text { text: "ETHRA"; ... }` pada kolom search di `ui/panels/alttab.slint`.
  4. QA independen (`bloom-qa`) `PASS`: `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-overlay --all-targets`, dan `git diff --check` lulus.

### `#023` — `[2026-12-18]` Perbaiki force close pindah tab (`BorrowMutError`) & aktifkan `femtovg-wgpu` 60+ fps
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. Memperbaiki panic `RefCell` `BorrowMutError` di `crates/ethra-app/src/notch.rs` (`morph_timer`): meng-copy `tab_transition` dan `transition` ke lokal sebelum blok `if let` agar temporary `Ref` dilepas sebelum `borrow_mut() = None`.
  2. Mengaktifkan feature `renderer-femtovg-wgpu` di `crates/ethra-app/Cargo.toml` dan memakai renderer Direct3D `femtovg-wgpu` dengan fallback `software` (serta override `ETHRA_APP_RENDERER`) di `crates/ethra-app/src/main.rs` agar animasi Notch berjalan mulus di GPU (60+ FPS).
  3. QA independen (`bloom-qa`) `PASS`: `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (47/47), dan `git diff --check` lulus.

### `#022` — `[2026-12-18]` Rapatkan tepi atas 1px, kurangi whitespace idle, & haluskan animasi tab/konten
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. Menggeser tepi atas `Path` shell di `ui/windows/notch.slint` ke `y: -1` agar menyatu penuh dengan tepi atas layar tanpa garis/jarak 1 px.
  2. Mengurangi whitespace idle dengan lebar idle dinamis (`176 px` base + indikator aktif `media`/`shelf`/`unread`) di `ui/windows/notch.slint` dan `crates/ethra-app/src/notch.rs` (`idle_shell_width` + `notch_window_size_for_window`).
  3. Menghaluskan animasi tab bar saat hover (`clip: true` + progressive opacity, animasi `width`/`opacity`/`background`/`border-color`/`colorize` pada label pill tab) dan menambahkan animasi slide+fade konten tab sesuai arah scroll/klik (`tab_content_offset_x`, `tab_content_opacity`, `TabSwitchTransition` 190 ms ease-out cubic).
  4. QA independen (`bloom-qa`) `PASS`: `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (47/47), dan `git diff --check` lulus.

### `#021` — `[2026-12-18]` Parity Notch Ethra dengan Bloom (Visual, Morph, Notification, Control, Shelf, Media, Calendar)
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. **Fase A (`cfdc5a7`):** Menambahkan 23 SVG di `ui/assets/icons/`, sinkronisasi token Caelestia + `EthraTheme` dari settings, shell hitam + concave ears, pill tab bar + Pin/Close, dan atomic `SetWindowPos` morph (220 ms).
  2. **Fase B (`2f86c58`):** Menambahkan global scroll-event untuk pindah tab di seluruh Notch, modul `ethra-win32::system_metrics` (CPU/RAM/Battery), dan `ui/panels/control_panel.slint` (Wi-Fi/Bluetooth/Volume/Brightness/Metrics) yang terhubung ke `notch.rs`.
  3. **Fase C (`96af9d0`):** Menambahkan `open_notification_settings` (`ms-settings:notifications`), `open_action_center` (`Win+N`), auto-request + bypass sementara `WS_EX_NOACTIVATE` + polling fallback 3 detik + relative timestamp, serta layout parity `notification_panel.slint`.
  4. **Fase D (`284590a`):** Menambahkan Shelf auto-expand ke Tab 4 saat drag-enter/drop, `self_drag_active` guard, win32 clipboard native (`copy_text_to_clipboard`), multi-select, dan horizontal grid `shelf_panel.slint`.
  5. **Fase E (`c502b94`):** Menambahkan 2-kolom vinyl `media_widget.slint` (`460x220`) & compact `calendar_panel.slint` (`460x260`) dengan `EthraTheme`.
  6. **Fase 3B (`afa0f9b`):** Menambahkan `MediaCommand::Stop` + `media_worker.join()` pada shutdown `notch::run()`.
  7. **Fase 4 (Docs & Finalisasi):** Memperbarui `docs/work-log.md`, `docs/modules/notch/MODULE.md`, `docs/code-inventory.md`, dan menyelesaikan work doc `docs/2026-12-18-021-notch-bloom-parity.md`.

### `#013` — `[2026-12-17]` Tutup smoke manual prasyarat Slint #003

- **Rencana:** 1) catat konfirmasi user untuk Overlay, lifecycle/taskbar-AppBar, dan native domains; 2) selaraskan status #003/#005 di work log, work doc, inventory, dan module; 3) jalankan `git diff --check` dan checkpoint docs.
- **Hasil:** user mengonfirmasi ketiga kelompok smoke PASS. Catatan menandai #003 lengkap; exact DWM present-rate tidak diklaim dan tetap pekerjaan polish #004.
- **Verifikasi:** pemeriksaan dokumentasi dan `git diff --check`; tidak ada perubahan kode atau klaim hasil instrumentasi.

### `#001` — `[2026-12-12]` Inventaris Kode Migrasi Slint & Pembaruan Aturan Master Orchestrator
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. Membuat dokumen inventaris kode lengkap [docs/code-inventory.md](./code-inventory.md) untuk mendukung migrasi di [docs/slint-migration-plan.md](./slint-migration-plan.md) (mencakup 16 file Rust backend + metrik coupling Tauri, 60 file frontend dipetakan ke 4 window Slint, 133 `#[tauri::command]`, 35+ event `app.emit`/`listen`, 87 key `bloom-*`, 115 ikon Lucide + 11 SF SVG, dependensi, scripts/CI, dan invariant kritis).
  2. Membuat buku catatan pekerjaan terpusat [docs/work-log.md](./work-log.md) sebagai indeks urutan plan (`#001`, `#002`, ...) dan log apa saja yang sudah dikerjakan.
  3. Mengaktifkan auto-run untuk `/bloom-orchestrator` dengan menambahkan YAML frontmatter `trigger: always_on` di `.agents/rules/bloom-orchestrator.md`.
  4. Memperbarui `.agents/rules/bloom-orchestrator.md`, `AGENTS.md`, `.agents/skills/bloom-orchestrator/SKILL.md`, `.agents/skills/bloom-orchestrator/references/templates.md`, serta prompt subagent `bloom-explorer` dan `bloom-docs` agar agen selalu:
     - membaca `docs/code-inventory.md` sebelum memulai eksplorasi/perencanaan/implementasi,
     - mencantumkan **Tanggal (`YYYY-MM-DD`)** dan **Nomor Urut Plan (`#NNN`)** pada setiap plan pekerjaan (FULL maupun LITE),
     - mencatat pekerjaan yang sudah dikerjakan dan rinciannya di `docs/work-log.md` (plus work doc & `MODULE.md`).

### `#003` — `[2026-12-12]` Prasyarat Slint Sebelum Notch — progres
- **Status:** `IN_PROGRESS`
- **Apa saja yang dikerjakan sampai checkpoint ini:**
  1. Fase A1 menyelaraskan arsitektur migrasi dan inventaris dengan crate `ethra-*`, host Tauri/sidecar, serta state aktual; commit `1c543f7`.
  2. Fase A2 menambahkan host Slint `ethra-app` ke workspace; commit `a8c5955`.
  3. Fase B1 membuktikan dua window, alpha, click-through, dan jalur renderer; commit `a8b6bff` dan catatan lockfile `92bc6f9`.
  4. Fase B2a1 menambahkan DWM Mica ke host Slint; verifikasi manual backdrop dan quality gate lulus; checkpoint `fa817ac`.
  5. Fase B2a2 menambahkan fallback native caption drag setelah `WindowMoveArea` tidak menggeser jendela di PoC; verifikasi perpindahan dan interaktivitas tombol lulus; checkpoint `fa817ac`.
  6. Fase B2b menambahkan tray icon dengan menu `Show Controls` dan `Quit PoC`, memindahkan callback menu ke event loop Slint, dan menjaga handle tray tetap hidup. Diagnosis 2026-12-13 menemukan proses sandbox berjalan pada `Low Mandatory Level`, sehingga registrasi tray gagal dengan `Access is denied (os error 5)`; pemeriksaan sekarang mendeteksi kegagalan dan mencoba membangun ulang icon sekali. Run medium-integrity mencatat `Tray icon registration verified`; QA statis lulus dan user mengonfirmasi ikon serta kedua aksi menu berhasil. **Checkpoint:** `01b9224`.
  7. Fase B3 mengaktifkan embed resource untuk software renderer, menampilkan sample RGBA 32×24 melalui `SharedPixelBuffer` dengan alpha per pixel, dan memakai font variable Syne berlisensi OFL pada PoC. Build, Clippy, 4 unit test dan pemeriksaan visual font/sample lulus. **Checkpoint:** `9c27f22`.
  8. Fase C1 menambahkan raw-map settings store di `ethra-core` yang menjaga key `bloom-*` tak dikenal, menyimpan nilai sebagai string, mendukung BOM/file hilang, menolak overwrite file rusak, dan menguji update antar-thread. QA dan seluruh gate workspace lulus. Mutex masih process-local. **Checkpoint:** `24474d9`.
  9. Fase C2a menambahkan `ShellEvent` bertipe untuk sepuluh event inti, DTO payload, `EventSink`, serta kontrak `WindowController`; QA dan seluruh gate workspace lulus (14 tes). Event lain dan adapter host belum dikerjakan; adapter harus mengirim payload inner variant agar kompatibel dengan listener lama. **Checkpoint:** `532db39`.
  10. Fase C2b1 menambahkan 13 event interaksi dengan nama kompatibel dan payload raw; `ShellEvent` tidak lagi serializable sebagai envelope. QA memeriksa emitter Tauri, bentuk JSON, dan workspace gate (16 tes) PASS. Event domain kompleks dan adapter runtime masih menunggu. **Checkpoint:** `586aa2a`.
  11. Fase C2b2a menambahkan payload typed untuk 5 event Alt+Tab dan 3 event Shelf. QA cocokkan bentuk JSON files/text, posisi Shelf, dan enum Alt+Tab dengan listener lama; gate workspace (18 tes) PASS. Event Bluetooth/notifications/updater dan adapter runtime belum ada. **Checkpoint:** `678d0c9`.
  12. Fase C2b2b menambahkan payload typed untuk enam event Bluetooth, notifikasi Windows dan updater. QA independen mencocokkan emitter Tauri dan listener TypeScript; `cargo check`, Clippy, test workspace (21 tes) dan diff-check PASS. `ShellEvent` kini memodelkan 37 event; `splash-done`, `weather-refresh`, `dock-win-number` dan adapter runtime masih tersisa. **Checkpoint:** `57facf2`.
  13. Fase C2b2c menambahkan tiga event terakhir: splash (null), shortcut dock (index numerik), dan refresh cuaca (koordinat atau `true`). QA emitter/listener dan semua gate workspace PASS (23 tes); katalog sekarang mencakup 40 event, sedangkan adapter production ke Slint masih belum ada. **Checkpoint:** `6465d1c`.
  14. Fase C3a menambahkan `SlintEventSink` yang menjadwalkan pasangan nama/payload raw ke callback di event loop; QA check, Clippy, test workspace (23 tes) dan diff-check PASS. Callback PoC hanya logging; producer dan handler fitur belum diintegrasikan. **Checkpoint:** `78296ae`.
  15. Fase C3b mengimplementasikan WindowController native Win32, mendaftarkan HWND controls/overlay, dan membersihkan registrasi setelah loop normal. QA check/Clippy/test workspace (26 tes) dan diff-check PASS. Batas teardown/reuse HWND dan DPI-awareness dicatat di work doc; callback event masih belum terhubung ke producer fitur. **Checkpoint:** `3320249`.
  16. Fase D1 memindahkan `MediaSessionItem` menjadi DTO kanonis `ethra-core`, menjaga re-export pada path Events dan Tauri, serta menambahkan dependency/lock entry. QA serialization shape dan semua gate workspace (27 tes), Tauri check locked, diff-check PASS. **Checkpoint:** `b867ace`.
  17. Fase D2 memindahkan logger ber-rotasi ke `ethra-core`, dengan wrapper Tauri yang mempertahankan path, panic hook, versi Bloom, dan API callers. QA workspace (30 tes), Tauri check locked, dan diff-check PASS. **Checkpoint:** `4edd5a1`.
  18. Fase D3 menyatukan `AudioSessionInfo` pada tipe core yang sudah dipakai mixer Win32/Overlay; re-export menjaga caller Tauri dan tes JSON shape. QA seluruh gate workspace (31 tes), Tauri check locked, dan diff-check PASS. **Checkpoint:** `519721d`.
  19. Fase D4 menyatukan `WifiStatus` ke core, menjaga fields dan null `Option`, dengan caller Tauri via re-export. QA semua gate workspace (32 tes), Tauri check locked, dan diff-check PASS. **Checkpoint:** `56cf52a`.
  20. Fase D5 menjadikan `ethra_core::types::ScreenRect` tipe kanonis untuk geometri Tauri `IntRect`; re-export mempertahankan import lama, dan tes JSON/round-trip serta QA seluruh gate lulus (33 tes). **Checkpoint:** `0829b67`.
  21. Fase C4 menambahkan OS file lock bersama untuk raw-map core dan jalur Tauri; Tauri settings dipindah ke path kanonis dengan migrasi sekali jalan yang menyimpan file legacy. Uji subprocess mempertahankan disjoint-key updates; QA workspace 38 tes dan Tauri 55 tes PASS (1 ignored). **Checkpoint:** `b053ab4`.
  22. Fase C5 mengganti logger PoC dengan router handler yang dapat didaftarkan; fallback event tak terdaftar tetap log. Tes backend Slint headless membuktikan callback berjalan di thread event loop, tes enqueue error dan kontrak 40 event lulus; QA workspace 42 tes, Tauri check locked, dan diff-check PASS. **Checkpoint:** `ff1cff7`.
  23. Fase C6a mengarahkan producer Alt+Tab keyboard dan edge ke satu `EventSink`, dengan konversi typed event dua arah dan dispatcher UI tetap tunggal. QA memverifikasi lima nama/payload, lifetime sink, error handling, serta workspace gates (43 tes) PASS. **Checkpoint:** `d9d53be`.
  24. Fase C6b mengarahkan mouse hook ke sink yang sama dan menambahkan owner thread handle; queue-ready handshake mencegah race, `WM_QUIT` menghentikan loop, HHOOK dilepas di worker, dan Overlay menunggu join setelah `ui.run()`. QA workspace 43 tes PASS; jalur stop/unhook belum smoke-tested di desktop Windows. **Checkpoint:** `8ef18ab`.
  25. Fase C7 menambahkan guard registrasi HWND reverse-order dan memindahkan lookup ke event loop aktif setelah smoke menemukan HWND belum siap saat `show()` kembali. Retry terbatas berhasil mendaftarkan dua window; controlled loop quit mencatat cleanup dua registrasi dan keluar 0. Tes dua HWND dan QA akhir 44 tes PASS. **Checkpoint:** `0392936`, remediation `8761be1`.
  26. Fase C8 menutup Fase C setelah QA independen workspace/Tauri, kontrak 40 event, settings, producer, hook dan controller lulus; smoke Winit mengonfirmasi registrasi/cleanup. Fase C ditandai `DONE`; Fase D tetap berjalan. **Checkpoint:** docs `2fcb364`.
  27. Fase D6a memindahkan AppInfo dan VirtualDesktopInfo ke core dengan re-export Tauri; test serde menjaga shape, omission/null dan round-trip. QA workspace 46 tes dan Tauri check PASS. **Checkpoint:** `fba18d6`.
  28. Fase D6b memindahkan brightness/volume/timestamp ke `DisplayControlState`; singleton `Arc` dimiliki Tauri dan dipakai bersama oleh commands dan workers. QA workspace check/Clippy/tests (49), Tauri check, dan diff-check PASS. **Checkpoint:** `4f43cf3`.
  29. Fase D7 memindahkan DTO/persistence model dan policy updater murni ke `ethra-core`, menjaga re-export command serta plugin/IO/event Tauri. QA memverifikasi JSON legacy, parser UTC, boundary umur/retry, dan seluruh gate workspace/Tauri (55 tes). **Checkpoint:** `084a9ca`.
  30. Fase D8a memusatkan IO dokumen JSON generik pada core tanpa mengubah RawSettings string-map atau wrapper/path/cache Tauri; urutan mutex→OS lock dipertahankan. QA memverifikasi nilai nested/key asing, BOM, file malformed, atomic replace/cleanup dan seluruh gate workspace/Tauri (59 tes). **Checkpoint:** `675dc8b`.
  31. Fase D8b mengaudit dan mempertahankan monitor/work-area serta icon raw-RGBA yang telah berada di `ethra-win32`, lalu mengekstrak konversi DPI 96-baseline menjadi helper murni. WIC Base64 Tauri tetap untuk kontrak caller lama dan ditandai untuk D16. QA workspace 60 tes, Tauri check, dan diff-check PASS. **Checkpoint:** `ebcaead`.
  32. Fase D9a mengganti DTO notifikasi lokal dengan re-export `WindowsNotificationPayload` dari core; path lama dan delapan field JSON/payload event dipertahankan serta diuji. QA independen workspace check/Clippy/test (60 tes), Tauri check locked, rustfmt target, dan diff-check PASS. **Checkpoint:** `1d3d0fc`.
  33. Fase D9b1 menutup lifecycle listener notifikasi pada command helper, tray Quit/Restart, console-control, updater install, dan RunEvent Exit. Token dilepas di luar mutex; Condvar membuat stop serentak menunggu penyelesaian unregister dan start diblokir setelah shutdown. QA independen PASS; workspace check/Clippy/test (60), Tauri check/test, dan diff-check PASS. **Checkpoint:** `7c62bcc`.
  34. Fase D9b2 menambahkan `WindowsNotificationService` murni Tauri di `ethra-win32`, feature WinRT workspace, payload typed `EventSink`, serta API permission/list/clear/remove/open dan listener. Parsing, fallback, skip error record, urutan newest-first, validasi ID dan event best-effort diuji. QA PASS; workspace 66 tes, Tauri 54 tes lulus/1 ignored, rustfmt dan diff-check PASS. **Checkpoint:** `60f1412`.
  35. Fase D9b3 mengganti implementasi Tauri duplikat dengan adapter ke singleton `WindowsNotificationService`; EventSink meneruskan nama/payload raw dan setup menginisialisasi sebelum command aktif. Prompt izin tetap main-thread dan semua shutdown path menghentikan owner listener yang sama. QA PASS; workspace 66 tes, Tauri 51 tes lulus/1 ignored, check/Clippy/rustfmt/diff-check PASS. **Checkpoint:** `051bb79`.
  36. Fase D10a memindahkan DTO `WifiNetwork`/`WifiNetworkList` ke `ethra-core::wifi` dan mempertahankan re-export dari path Tauri; QA memastikan semua field dan JSON `Option` null tetap kompatibel. Workspace 67 tes, check/Clippy, Tauri check, rustfmt terarah dan diff-check PASS. **Checkpoint:** `b881a3f`.
  37. Fase D10b memindahkan operasi WLAN ke `ethra-win32`, menambahkan EventSink watcher ber-owner dan fitur Win32 workspace; QA awal menemukan race stop/connect dan Fase 3B memperbaikinya dengan gate bersama. QA ulang PASS; workspace 79 tes, check/Clippy, rustfmt dan diff-check lulus. **Checkpoint:** `83038fb`.
  38. Fase D10c1 mengubah `Client` ke token handle opaque private sehingga `WifiNotificationWatcher` dapat dimiliki `Arc` host Tauri; compile-time test menegaskan `Send + Sync`. QA PASS; workspace 80 tes, check/Clippy, rustfmt target dan diff-check lulus. **Checkpoint:** `d0ac6ac`.
  39. Fase D10c2 mengganti WLAN Tauri duplikat dengan adapter EventSink ke watcher tunggal; enam command dan `spawn_blocking` kompatibel. Watcher berhenti sebelum cleanup pada console/tray/command/updater dan Exit fallback. QA PASS; workspace 80 tes, Tauri 47 lulus/1 ignored, check/Clippy/diff-check lulus. **Checkpoint:** `ecb47cb`.
  40. Fase D11a memindahkan helper get/set WinRT Radio ke `ethra-win32::radio`; empat caller radio Wi-Fi/Bluetooth mempertahankan signature dan `spawn_blocking`, status missing-radio, serta error lama. QA independen PASS; workspace 80 tes, Tauri 47 lulus/1 ignored, Clippy Tauri memiliki 13 warning lama di luar radio. Smoke perangkat fisik tersisa. **Checkpoint:** `a618302`.
  41. Fase D11b1 menyiapkan fitur Windows Bluetooth dan `windows-collections 0.3.2` untuk crate Win32 serta menyelaraskan kedua lockfile; service native belum dipindahkan. QA independen PASS; workspace 80 tes dan Tauri 47 lulus/1 ignored, dengan 13 warning Clippy Tauri lama. **Checkpoint:** `66dd4ac`.
  42. Fase D11b2 menambahkan `BluetoothService` bebas Tauri dengan EventSink untuk list, audio connect/disconnect, discovery, pairing dan paired/discovery watchers. Stop idempoten menolak kerja baru, membatalkan jawaban pairing, serta drain operasi/callback aktif. QA PASS; workspace 87 tes (32 Win32), Tauri 47 lulus/1 ignored dan gates/rustfmt lulus. **Checkpoint:** `e717c9b`.
  43. Fase D11c mengganti implementasi Bluetooth command dengan adapter singleton ke `BluetoothService`; enam signature, worker `spawn_blocking`, payload event, dan re-export `BtDevice` tetap. QA audit IPC end-to-end PASS; workspace 87 tes, Tauri 45 lulus/1 ignored, check/Clippy/rustfmt/diff-check lulus. Smoke fisik tersisa; shutdown host lanjut di D11d. **Checkpoint:** `fb6eb02`.
  44. Fase D11d memasang stop Bluetooth sebelum cleanup pada console, tray, command Quit/Restart, updater dan Exit fallback. Helper no-op sebelum init/idempoten, mencatat error tanpa memotong cleanup; Exit fallback melepas AppBar sebelum restore taskbar. QA PASS; workspace 87 tes, Tauri 45 lulus/1 ignored dan semua gates lulus. Smoke perangkat fisik tetap tersisa. **Checkpoint:** `5cd71c3`.
  45. Fase D12a memindahkan DTO `ShelfPreview` ke `ethra-core::shelf` dan mempertahankan re-export pada path Tauri; bentuk `thumb`/`text`/`folder` termasuk nilai null tetap kompatibel. QA PASS; workspace 88 tes, Tauri 45 lulus/1 ignored, check/Clippy, rustfmt terarah dan diff-check lulus. D12b–D12f masih berjalan. **Checkpoint:** `c85ed8f`.
  46. Fase D12b menambahkan base64/image/zip dan fitur WinRT PDF/Storage ke dependency workspace `ethra-win32`; codec image dibatasi ke format Shelf yang didukung dan dependency Tauri tetap utuh. QA PASS; workspace check/Clippy dan 88 tes lulus; diff-check lulus. `cargo fmt --all -- --check` masih menemukan drift lama di file di luar scope. **Checkpoint:** `075095e`.
  47. Fase D12b2 menyinkronkan `src-tauri/Cargo.lock` dengan dependency base64/image/zip yang digunakan `ethra-win32`. QA PASS; Tauri `cargo check --locked` dan test (43 lulus/1 ignored), serta `git diff --check` lulus. **Checkpoint:** `f2116ef`.
  48. Fase D12c memindahkan generator preview Shelf ke `ethra-win32`; adapter Tauri tetap mengembalikan DTO dan PNG data URI, memakai helper HBITMAP→RGBA bersama. QA PASS; workspace 95 tes/check/Clippy, Tauri 43 lulus/1 ignored/check, rustfmt terarah dan diff-check lulus. Explorer/PDF runtime smoke belum dilakukan. **Checkpoint:** `109739b`.
  49. Fase D12d memindahkan OLE drop-target Shelf ke `ethra-win32::shelf`, dengan payload file/teks dikirim melalui `EventSink`; adapter Tauri dan lifecycle HWND tetap di D12e. QA PASS; workspace 98 tes/check/Clippy, Tauri 43 lulus/1 ignored/check/test, rustfmt terarah dan diff-check lulus. Live HWND smoke pending. **Checkpoint:** `cbb1c4d`.
  50. Fase D12d2 memperlakukan `IsWindow == false` sebagai target yang sudah dicabut OS; kegagalan revoke pada HWND hidup mempertahankan owner untuk retry. QA PASS; workspace check/Clippy dan 99 tes (4 app, 52 core, 43 Win32), rustfmt terarah dan diff-check lulus. Race `IsWindow`/`Revoke` non-atomic dan live HWND smoke pending. **Checkpoint:** `c3f0a77`.
  51. Fase D12e menghubungkan EventSink Tauri dan owner TLS main-STA untuk registrasi Shelf awal/tertunda serta stop sebelum jalur teardown. Stop dispatch dibatasi 3 detik; timeout tidak membatalkan callback sehingga Exit fallback mencoba lagi. QA PASS; workspace check/Clippy/99 tes, Tauri check dan 43 lulus/1 ignored; 13 warning Clippy Tauri lama. Live OLE/WebView2 smoke pending. **Checkpoint:** `4436207`.
  52. Fase D12f menyelesaikan audit drag-out tanpa perubahan kode. `App.tsx startDrag` hanya mengirim file dengan capture kiri/threshold 6 px, selected paths atau satu path, thumbnail/fallback icon, dan completion menutup notch kecuali self-drop; listeners menekan self-enter serta mendeduplikasi paths. `tauri-plugin-drag` tetap aktif dan dicatat di App/main/Cargo/package lock. QA PASS; native `DoDragDrop` ditunda sampai UI Shelf Slint terintegrasi dan smoke Windows lulus. Live OLE/WebView2 smoke masih pending. **Checkpoint:** `audit`.
  53. Gate software D12 ditutup setelah QA PASS pada D12a–D12f; live OLE/WebView2 smoke tetap dicatat terpisah dan pending. D13a direncanakan sebagai migrasi tiga file DTO/helper pure DockExtra ke core dengan re-export Tauri, tanpa memindahkan operasi Win32. **Checkpoint:** `docs` (tanpa commit kode).
  54. D13a memindahkan DTO `DockExtra`/`CustomFolder` dan helper parsing/label drive pure ke `ethra-core`, sambil menjaga re-export Tauri. QA PASS; workspace check/Clippy/103 tes, Tauri check dan 39 lulus/1 ignored, precedence test terarah, rustfmt dan diff-check lulus; 13 warning Clippy Tauri lama. Coupling semantik kecil pada konstanta tipe drive diterima; operasi open/eject tetap Tauri. **Checkpoint:** `0be7446`.
  55. D13b memindahkan listing drive/folder/custom folder, recycle-bin entry dan ikon shell/cache ke `ethra-win32::dock_extras`; Tauri tetap menangani open/eject. Fitur WNet workspace mendukung mapped drives. QA PASS; workspace check/Clippy/106 tes, Tauri check dan 39 lulus/1 ignored, rustfmt terarah dan diff-check lulus; runtime Windows smoke drive/network/icons/recycle-bin pending. **Checkpoint:** `75c074b`.
  56. D13c memindahkan open/eject ke `ethra-win32::dock_extras`, menjadikan command Tauri dispatcher tipis. QA PASS; workspace check/Clippy/108 tes, Tauri check dan 39 lulus/1 ignored, rustfmt dan diff-check lulus. Gate software D13 ditutup; Windows smoke drive/network/icons/recycle-bin/open/eject tetap pending manual. **Checkpoint:** `2bab50f`.
  57. Rencana lanjutan D14a–D14c Tray ditambahkan pada 2026-12-14 untuk #003: DTO/JSON core + re-export, discovery/enumeration Win32 dengan app-name resolver injeksi, lalu activation/context-menu host interface dan adapter lifecycle Tauri. Scope masing-masing 3/4/3 file; smoke medium-integrity mencakup Explorer tray, grouping/order, promoted/overflow, activation/menu dan cleanup. **Status:** `PLANNED` (belum ada implementasi/checkpoint kode).
  58. D14a memindahkan DTO `TrayApp` ke `ethra-core::tray` dengan JSON serialization tests dan mempertahankan path Tauri melalui compatibility re-export; field `name`, `path`, `tray_ids`, `window_handles` tetap sama. QA PASS; workspace check/Clippy dan 110 tes, Tauri check dan 39 lulus/1 ignored. Rustfmt terarah core/lib; drift fmt lama di `src-tauri/src/tray.rs` tidak disentuh. D14b discovery/enumeration dan D14c interaction/lifecycle masih TODO. **Checkpoint:** `15bc000`.
  59. D14b memindahkan Registry/window discovery dan tray enumeration ke `ethra-win32::tray`, dengan resolver nama dari Tauri. GUID/UID diverifikasi terhadap icon live; filtering own/Explorer, grouping case-insensitive, resolver-once dan path sorting dipertahankan. QA PASS; workspace check/Clippy/111 tes, Tauri check dan 38 lulus/1 ignored; diff-check lulus. Smoke medium-integrity discovery/grouping pending. **Checkpoint:** `5ece1cd`.
  60. Rencana D14c direvisi pada 2026-12-14 menjadi D14c1 (TrayHost, exposure Explorer, activation; 2 file) dan D14c2 (context-menu placement/wait/focus fallback, hapus duplikasi Tauri; 2 file). Transfer mekanis awal dihentikan sebelum service Win32 ditulis dan file aktif dipulihkan ke checkpoint D14b; tidak ada kode perubahan/commit D14c. `commands.rs` dapat tetap memanggil wrapper yang sama. **Status:** `PLANNED`.
  61. D14c1 menambahkan `TrayHost`, guard exposure Explorer dan aktivasi UIA ke `ethra-win32::tray`; adapter Tauri tetap memasok state/naming, sementara context-menu tetap untuk D14c2. QA PASS; workspace check/Clippy/111 tes, Tauri check/test (38 lulus/1 ignored), Clippy dengan 11 warning lama di file lain, dan diff-check lulus. Smoke medium-integrity masih pending. **Checkpoint:** `ba47235`.
  62. D14c2 memindahkan penempatan native context menu, penantian menu tutup dan fallback fokus ke `ethra-win32::tray`; duplikasi interaction Tauri dihapus, wrapper command dan adapter `TrayHost` tetap kompatibel. Gate software D14 selesai; QA PASS; workspace/Tauri check, Clippy dan tests lulus, 50 tes Win32, diff-check lulus. Smoke tray Windows medium-integrity masih pending. **Checkpoint:** `3c6f4e1`; Plan #003, 2026-12-14.
  63. D15a menyatukan per-app audio enumeration dan volume/mute pada implementasi Win32 yang memindai semua active render endpoints; API legacy Slint memakai layanan yang sama dan wrapper Tauri mempertahankan IPC, nama serta error. QA PASS; workspace/Tauri check, Clippy dan tests lulus. Assertion diagnostics existing sempat gagal sekali; test terarah dan full rerun lulus. Smoke audio multi-device manual masih pending. **Checkpoint:** `c78d2cd`; Plan #003, 2026-12-14.
  64. D15b memindahkan writer brightness WMI internal dan DXVA2/DDC/CI eksternal ke `ethra-win32::brightness`; `Win32_System_Wmi` diaktifkan pada crate Win32. Lifecycle sender, coalescing nilai terbaru, clamp 0–100, event/command contract dan cleanup monitor dipertahankan. QA PASS; workspace/Tauri check, Clippy, tests serta diff-check lulus; ada 8 warning Clippy Tauri lama. Smoke manual WMI internal dan monitor eksternal pending. **Checkpoint:** `cf7f410`; Plan #003, 2026-12-14.
  65. D16 memindahkan PrintWindow/GDI capture HWND ke `ethra-win32::thumbnail`; utility Tauri tipis dan tiga caller/cache tetap sama, RAII membersihkan handle. QA awal menemukan bitmap masih selected saat `GetDIBits`; diperbaiki dengan deselect sebelum call dan menghancurkan DC sebelum bitmap. QA final PASS; workspace/Tauri check, Clippy/tests lulus (4/58/50; Tauri 37 lulus/1 ignored), 7 warning Clippy Tauri lama, diff-check lulus. Smoke thumbnail Windows manual pending; WIC icon helper tetap terpisah. **Checkpoint:** `9dacfb1`; Plan #003, 2026-12-14.
  66. D17 menutup gate software backend Fase D setelah independent Explorer dan QA PASS. **Urutan:** 1) audit command yatim dan console/Exit shutdown cleanup; 2) gunakan AppHandle pada Ctrl-C/Break/Close untuk melepas AppBar, restore taskbar, dan set shutdown flag; 3) set shutdown flag di RunEvent Exit sebelum cleanup; 4) jalankan workspace/Tauri check, Clippy, tests serta diff-check. Workspace 4/58/50, Tauri 37 passed/1 ignored; 7 warning Tauri Clippy pre-existing. Checkpoint kode `37f6b87` (`fix(slint-migration): [D17] close shutdown and IPC audit gaps`). Semua manual Windows smoke masih pending: console Ctrl-C/Close dan taskbar/AppBar, tray medium-integrity, Dock Extras, audio multi-device, brightness WMI/DXVA2-DDC/CI, thumbnail, Wi-Fi/Bluetooth, Shelf/OLE/WebView2/live HWND. Plan #003, 2026-12-14.


### `#004` — `[2026-12-14]` Kontur overlay Slint dan target animasi 60 fps
- **Status:** `PARTIAL` — hitungan render Slint mencapai 62–65 fps; validasi visual dan presentasi DWM masih pending.
- **Apa saja yang dikerjakan:**
  1. Menambahkan `EdgeSurface` dengan kontur terbuka dan sambungan cekung, dipakai Alt+Tab kiri/kanan dan controls kanan dengan clipping isi dipertahankan. Checkpoint `f21a574`.
  2. Menambahkan flag diagnostik `--perf-smoke` yang melewati hook, membuka panel dan membalik animasinya tiap 200 ms. Profil build release dengan `SLINT_DEBUG_PERFORMANCE=refresh_lazy,console` mencatat 62–65 fps berulang pada layar 60 Hz; metrik ini menghitung render Slint, bukan presentasi DWM. Checkpoint `a72be3a`.
  3. QA software PASS: build release, workspace `cargo check --locked`, `cargo clippy --locked --workspace`, `cargo test --locked --workspace` (112 tes) dan diff-check. Tidak ditemukan bottleneck render yang membenarkan optimasi tambahan.
  4. CUA tidak menemukan HWND benchmark untuk screenshot. Verifikasi visual kontur, interaksi, posisi kiri/kanan, DPI/AppBar dan presentasi DWM masih perlu dilakukan; proses diagnostik sudah dihentikan.
  5. Mode `--perf-smoke` ditambah auto-exit 30 detik agar uji realtime tidak menahan terminal; build release terisolasi lulus. Checkpoint `4c8289d`.

### `#005` — `[2026-12-14]` Penutupan software prasyarat Slint #003
- **Status:** `PENDING_MANUAL` — QA software independen PASS; #003 tetap pending sampai smoke Windows dicatat.
- **Apa saja yang dikerjakan:**
  1. Menambahkan Settings Slint enam tab dengan catalog dari `SETTINGS.md`, shared settings path/file lock, external reload, reset/import/export, autostart/About serta palette light/dark/custom/adaptive. Key `bloom-*` dan format nilai string tidak berubah. Checkpoint C6 `a71f72a`, C7 `c77c6ea`.
  2. Mempertahankan Tauri/React sebagai jalur produksi dan Overlay Slint sebagai sidecar; sidecar kini dihentikan dan ditunggu pada tray/command Quit/Restart, console-control, window close dan Exit fallback. Checkpoint D4 `9876b97`.
  3. QA independen PASS: `cargo check --locked --workspace`, Clippy seluruh target dan tes workspace (125 lulus); Tauri check, Clippy seluruh target dan tests (37 lulus, 1 ignored); serta `git diff --check`. Tujuh warning Clippy Tauri berasal dari kode lama.
  4. Menyelaraskan tracker #003, code inventory, roadmap, work log dan module docs melalui F1 (`17e62ff`), F2 (`7d1f8f8`) dan F3 (checkpoint docs menunggu commit Orchestrator).
  5. Manual smoke Windows untuk Settings, Overlay, taskbar/AppBar, tray dan domain native masih pending; capture sebelumnya tidak membuktikan UI Bloom dan desktop digunakan, sehingga tidak dinyatakan lulus. Jangan mulai #002 sebelum checklist manual selesai.

### `#006` — `[2026-12-14]` Perbaiki clipping Settings Slint dan smoke Windows terisolasi
- **Status:** `COMPLETED` — Settings Slint smoke PASS; #003 tetap `PENDING_MANUAL` untuk Overlay, taskbar/AppBar, tray dan domain native.
- **Apa saja yang dikerjakan:**
  1. Menghilangkan ruang/spacing dari row kategori tak aktif melalui tinggi kondisional dan repeater layout tanpa spacing; ScrollView mengikuti tinggi konten agar semua baris dapat digulir.
  2. Menjalankan build terbaru pada Windows dengan APPDATA fixture; navigasi keenam tab, scroll Appearance, About, serta simpan Theme color terverifikasi. File settings pengguna tidak diubah.
  3. QA independen PASS: workspace `cargo check --locked`, workspace `cargo test --locked` (15 app, 58 core, 52 Win32), dan `git diff --check`.
  4. Overlay `--perf-smoke` tidak menghasilkan HWND yang dapat dicapture; host `bun run tauri dev` berhenti setelah log `Bluetooth service is stopped` dan child melaporkan exit code 255. Overlay visual/lifecycle, taskbar/AppBar/Ctrl-C/Close, tray medium-integrity, Dock Extras, audio multi-device, brightness internal/eksternal, thumbnail, Wi-Fi/Bluetooth fisik, Shelf/OLE/WebView2/live HWND tetap tercatat pending di work doc #003.
  5. Percobaan ulang 2026-12-14: launcher via Explorer tidak memulai proses; launch langsung `ethra-overlay.exe --perf-smoke` dengan fixture menghasilkan stdout/stderr kosong dan `cua.listWindows()` tidak menemukan HWND. Launch langsung `src-tauri/target/debug/bloom.exe` dengan window style hidden maupun normal keluar `0`, tetapi tidak menghasilkan HWND/proses yang bertahan. Log Bluetooth dari percobaan Tauri dev belum terbukti sebagai akar kegagalan. Smoke yang perlu runtime desktop/perangkat tetap pending; #003 tidak ditutup. **Checkpoint:** `b4eb3a3`.

### `#007` — `[2026-12-14]` Jalankan host Slint mandiri tanpa Tauri
- **Rencana:** 1) periksa CLI host Slint, 2) jalankan Settings standalone dan Overlay perf smoke, 3) dokumentasikan hasil serta batas visual.
- `cargo run --locked -p ethra-app -- --settings` membuka jendela `Bloom Settings` melalui `ethra-app.exe`, tanpa Tauri.
- `cargo run --locked -p ethra-overlay -- --perf-smoke` berjalan lalu keluar dengan exit code `0`; UI Automation tidak menemukan HWND Overlay, sehingga visual/interaksi Overlay masih pending.
- Tauri dev hybrid dengan `ETHRA_SLINT_OVERLAY=1` tetap gagal sebelum smoke karena `Failed to start Bluetooth watchers: Bluetooth service is stopped` (script exit `255`). Tidak ada perubahan settings pengguna. #003 tetap `PENDING_MANUAL`.

### `#008` — `[2026-12-14]` Pusatkan toggle vertikal pada baris Settings Slint
- **Rencana LITE:** 1) periksa layout komponen toggle bersama, 2) pusatkan track toggle terhadap tinggi baris, 3) jalankan pemeriksaan build dan catat hasil.
- Membungkus track dalam area kontrol setinggi baris dan menempatkannya di tengah; label, deskripsi, ukuran track, dan aksi toggle tidak berubah.
- `cargo check --locked -p ethra-app` PASS; pemeriksaan visual Settings setelah perubahan belum dilakukan.

### `#009` — `[2026-12-15]` Diagnosis launch Overlay Slint

- **Status:** `COMPLETED` untuk diagnosis; gate manual #003 tetap `PENDING_MANUAL`.
- **Plan:** 1) audit startup dan mode `--perf-smoke`, 2) amati proses/HWND/style native selama setup, 3) sinkronkan kesimpulan dan blocker.
- `cargo run --locked -p ethra-overlay -- --perf-smoke` keluar dengan kode `0`. Probe Windows melihat HWND berjudul `ETHRA Overlay`, `Responding=True`, visible setelah setup native, dan bounds monitor `48,0`–`1920,1200`.
- Pada detik 1/2, bit `WS_EX_TOOLWINDOW`, `WS_EX_NOACTIVATE`, dan `WS_EX_TOPMOST` aktif. `cua.listWindows()` tidak menampilkan window tersebut, sehingga laporan lama “HWND tidak ditemukan” dikoreksi menjadi keterbatasan inventaris CUA; penyebab filter CUA tidak dapat dipastikan dari API yang tersedia.
- Tidak ada kode produksi yang diubah. Visual/interaksi, click-through, DWM, hooks, taskbar/AppBar, tray dan smoke domain native belum terverifikasi; Notch #002 tetap tertahan.

### `#010` — `[2026-12-15]` Perbaiki startup Overlay Slint hybrid

- **Status:** `COMPLETED` untuk bug startup; gate manual #003 tetap `PENDING_MANUAL`.
- **Plan:** 1) telusuri CloseRequested/sidecar/Bluetooth startup race, 2) ganti disposal overlay dari `.close()` ke `.destroy()`, 3) jalankan check/Clippy/caller audit, 4) smoke runtime hybrid dan verifikasi cleanup.
- RCA: hanya hybrid yang menutup window Tauri `overlay`; `CloseRequested` memanggil `restore_taskbar_and_exit()`, menghentikan Bluetooth service saat watcher async memulai.
- Perbaikan satu baris di `src-tauri/src/main.rs`: `ov.destroy()` tidak memicu Quit saat sidecar mengambil alih. `cargo check --locked`, `cargo clippy --locked --all-targets`, CodeGraph, dan `git diff --check` PASS; ada 7 warning Clippy pre-existing di file lain. Test suite tidak dijalankan.
- Runtime hybrid menampilkan Bloom `Bloom Dock` dan proses sidecar `ethra-overlay.exe` tanpa pesan Bluetooth. Ctrl+C menghentikan proses; native taskbar kembali visible dan marker hilang. Script berhenti dengan kode 130 karena dihentikan manual.
- Visual/interaksi Overlay, semua taskbar/AppBar exit path, tray, dan smoke perangkat/domain native masih pending; Notch #002 belum siap.

### `#011` — `[2026-12-15; finalisasi 2026-12-17]` Perbaikan input dan animasi Overlay

- **Status:** `COMPLETED`; edge/search/menu dan kelancaran visual WGPU dikonfirmasi PASS oleh user. Exact DWM cadence belum diukur; checklist manual luas #003 tetap PENDING_MANUAL.
- **Apa saja yang dikerjakan:** timer dwell 16 ms pada thread hook dengan cleanup TLS, config generation dan cache geometri memungkinkan cursor diam pada physical/work-area edge memicu panel (`b066af6`).
- Fokus native pencarian, penerusan tombol edit ke Slint dan gesture left/right release dipisahkan; menu mengikuti row saat scroll dan membatalkan Peek (`054fa58`).
- Satu worker mailbox latest-request memuat daftar/ikon; UI memakai cache row/Image, generation guard membuang completion lama, dan cycle/confirm saat loading diantrikan (`cc23e3a`). QA juga memperbaiki race pemilihan hasil kedua saat mengetik sebelum load selesai serta pemulihan foreground saat panel ditutup.
- QA independen PASS: workspace check/Clippy seluruh target tanpa warning, 131 tes (15 app, 58 core, 2 overlay, 56 Win32), Tauri compatibility check dan diff-check. Check/Clippy Overlay dan dua regresi kembali PASS setelah penyesuaian benchmark.
- Profil release final `--perf-smoke` exit 0 setelah 30 detik dengan sembilan row window nyata mencatat 63–65 Slint render fps pada animasi berkelanjutan; maximum UI timer gap 76.84 ms bukan waktu frame DWM. Profil awal 30–31 fps mencakup idle antar animasi dan tidak menjadi pembanding untuk frame rate animasi aktif.
- Kontrak setting/IPC/event tetap; #003 tidak ditutup lewat hasil render FPS ini.

- **Pembaruan 2026-12-17:** setelah software renderer masih terasa sekitar 30 fps, user menguji dev hybrid dengan `ETHRA_OVERLAY_RENDERER=femtovg-wgpu` dan mengonfirmasi animasi lebih halus/oke; transparansi tidak dilaporkan bermasalah. Konfirmasi visual ini terpisah dari pengukuran present-rate DWM, yang belum dilakukan.
- Kandidat renderer `092dd4a` dilanjutkan default produksi FemtoVG-WGPU/Direct3D (`9e940ca`). Bila inisialisasi default gagal tanpa env override, startup fallback ke software; override eksplisit `software`/`femtovg-wgpu` tetap didukung.
- Check/Clippy Overlay seluruh target, build debug/release dan QA independen ulang PASS. Manual edge trigger, pencarian dan menu klik kanan sebelumnya juga PASS; sisa gate #003 tetap PENDING_MANUAL.

### `#012` — `[2026-12-17]` Audit kesiapan Dock Slint tanpa hybrid

- LITE / Audit dokumentasi: menilai kesiapan pengembangan Dock Slint dengan keputusan arsitektur pengguna bahwa Bloom Vue/Tauri dan Slint harus menjadi aplikasi terpisah, tanpa mode hybrid.
- Rencana: 1) cocokkan struktur dan urutan roadmap dengan keputusan tanpa hybrid; 2) periksa host/bridge Dock Slint dan prasyarat migrasi di inventaris serta work log; 3) catat verdict dan blocker untuk Dock.
- Status: COMPLETED — belum siap memulai Fase 5 sebagai migrasi Dock penuh; lihat [catatan modul Dock](./modules/dock/MODULE.md).

### `#014` — `[2026-12-17]` Implementasi migrasi Notch Slint mandiri

- **Tanggal dan urutan plan:** `2026-12-17`, `#014`.
- **Rencana:** 1) audit plan dan kontrak, siapkan shell Notch mandiri; 2) migrasikan kalender, persistensi, dan cuaca; 3) implementasikan SMTC/media dan visualizer; 4) migrasikan notifikasi, Shelf, OLE/AppBar/lifecycle; 5) jalankan QA dan smoke serta selaraskan docs.
- **Status:** IN PROGRESS — fase A–H lulus gate software dan I1 migrasi storage selesai; I2 smoke/parity/cutover masih tertunda.
- **Pencapaian:** shell, kalender/tugas tersimpan, layanan/widget cuaca, SMTC, panel media, visualizer loopback FFT, notifikasi, Shelf, OLE Shelf inbound/outbound, registrasi AppBar Notch, migrasi localStorage TODO/Shelf, serta fix posisi post-show. Checkpoints: `f9ab897`, `601ccc8`, `d017fb5`, `dc373c7`, `917c7e9`, `8f74046`, `daa7761`, `f215dae`, `a1d7767`, `3d72f44`, `777fb83`, `97581c0`, `8332638`, `6c6fa08`, `b69c2bf`, `19f1ee1`, `f69160d`, `0450315`, `1f3087a`, `0b1677b`, `d18f16b`, `bd705c0`.
- **QA independen:** PASS untuk software gates; workspace check/Clippy/tests (158), `bun run build`, `git diff --check`. Fix posisi mendapat check, Clippy, diff-check dan 35 tes app PASS. Manual smoke belum lengkap: Escape menghentikan sesi awal setelah duplicate OLE ditemukan; screenshot lanjutan membuktikan `--notch` berjalan tetapi posisi salah. OLE dan posisi sudah diperbaiki secara software; drag langsung serta posisi runtime perlu dikonfirmasi ulang.

### `#015` — `[2026-12-17]` Redesign idle Notch dan morph hover

- **Rencana:** 1) terapkan posisi startup setelah event loop aktif; 2) samakan surface dengan Alt+Tab, hapus wordmark, tampilkan tanggal/jam/badge saat idle dan label tab aktif saja; 3) animasikan morph UI dan native window saat hover/pin; 4) jalankan QA independen dan sinkronkan docs.
- **Hasil:** startup top-center, idle pill 200×40, Notifications 460×220, Calendar 460×560; transisi native 220 ms. Visualizer Media mengikuti hover maupun pin. Tidak ada IPC/event/setting baru.
- **QA:** check PASS, 37 tes PASS, Clippy PASS dengan dua warning lama di `audio.rs` dan `weather.rs`, CodeGraph caller audit dan diff-check PASS. Tes visual manual Windows masih pending.
- **Checkpoint kode:** `d173651` (posisi startup), `be6ee0d` (desain dan morph). Smoke manual: jalankan `cargo run --locked -p ethra-app -- --notch`, uji posisi idle, hover in/out, tab aktif, badge/jam, Media hover/pin, Calendar/Shelf dan posisi monitor.

### `#016` — `[2026-12-17]` Stabilkan hover dan shell idle Notch

- **Rencana:** 1) debounce pointer leave 140 ms dan cek union rect current/target; 2) pertahankan pin serta resize/morph; 3) ubah idle shell ke 280×56/radius 14; 4) QA dan docs.
- **Hasil:** panel tetap terbuka saat pointer berpindah ke tab atau kembali sebelum grace timeout; pin `+` menahan panel, `×` melepasnya. Shell idle memakai surface kecil Alt+Tab-style.
- **QA:** check PASS, 39 tes PASS, Clippy PASS dengan dua warning lama, CodeGraph dan diff-check PASS. Smoke pointer manual Windows pending.
- **Reproducer:** `cargo run --locked -p ethra-app -- --notch`; sweep pointer idle→tabs→keluar, uji return-within-grace, pin `+`/`×`, Media/Calendar/Shelf.

### `#017` — `[2026-12-18]` Stabilkan interaksi Notch, kontrol media, dan Calendar dua kolom

- **Status:** `COMPLETED` untuk implementasi dan QA software; verifikasi interaksi visual manual Windows sebagian masih pending.
- **Hasil:** klik shell/tab mengunci fokus dan klik luar melepasnya; hover-only memakai grace period; shell idle menampilkan status unread/media/Shelf tanpa ikon tab; Media 460×360 menyediakan selector sesi yang bisa digulir dan kontrol playback; Calendar 560×400 memakai grid dan agenda dua kolom; morph native/UI berjalan dari progres transisi bersama.
- **QA independen:** `cargo check --locked -p ethra-app`, Clippy dan 41/41 tes PASS; CodeGraph caller/contract audit dan `git diff --check e5d659d..HEAD` PASS. Dua warning Clippy yang sudah ada: `crates/ethra-win32/src/audio.rs:143` dan `crates/ethra-app/src/weather.rs:169`.
- **Smoke visual:** `cargo run --locked -p ethra-app -- --notch` menampilkan panel Media dengan kontrol dan Calendar dua kolom 560×400; aplikasi dihentikan sesudahnya. Hover-only leave, fokus dan klik luar, indikator/kontur idle, serta pemilihan saat beberapa sumber audio aktif belum diuji dan tetap pending.
- **Perubahan kontrak:** tidak ada IPC, event, setting, dependency, window config, atau jalur lifecycle/AppBar baru/berubah. Checkpoint A `585cc85`, B `4e87515`, C `204caad`, D `5542353`, E `1a473c2`, QA EOF fix `1dca8a2`; checkpoint docs F2 `4b5d3de`.

### `#018` — `[2026-12-18]` Rapikan header idle dan kontur tepi Notch

- **Rencana:** 1) ratakan tanggal dan indikator idle dalam satu kelompok; 2) hapus tombol `+` dan ruang kosong dari slot tab idle; 3) bentuk ulang bahu notch dengan Bézier dan tutup hairline pada tepi layar; 4) jalankan check Slint, diff-check, lalu sinkronkan catatan modul.
- **Hasil:** label tanggal dan ikon idle disejajarkan, kelompok status dirapatkan, tab tersembunyi tidak lagi mengambil slot layout, `+` dihilangkan dan `×` hanya muncul saat panel fokus. Kontur bahu diperpanjang ke luar, dengan path menimpa 1 px pada tepi atas.
- **QA:** `cargo check --locked -p ethra-app` dan `git diff --check` PASS. Visual contour, posisi edge-to-edge, serta alignment pada monitor Windows tetap perlu dikonfirmasi manual. Tidak ada kontrak IPC/event/setting yang berubah.

### `#019` — `[2026-12-18]` Sesuaikan notch idle dengan referensi

- **Apa saja yang dikerjakan:** ukuran native/Slint idle berubah dari 280×56 menjadi 254×44; badan hitam sekitar 30 px dibuat menyempit ke bawah dengan bayangan, indikator magenta di kiri, tanggal putih tebal, dan badge angka unread aktual di kanan.
- **Transisi:** `shell-open-progress` dianimasikan terpisah dari opacity konten agar hover/collapse halus dan perpindahan antar tab terbuka tidak memunculkan shell idle.
- **QA:** `cargo check --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (41/41), CodeGraph caller audit, dan diff-check PASS. Dua warning Clippy lama di `audio.rs` dan `weather.rs`.
- **Smoke Windows:** fixture APPDATA terisolasi; idle, Control, Media, Calendar, perpindahan tab terbuka, klik luar/collapse, dan exit 0 teramati. Badge dengan unread positif dan skala DPI selain yang dipakai saat uji belum diuji. Tidak ada IPC, event, setting, AppBar, atau lifecycle yang diubah.

### `#020` — `[2026-12-18]` Sejajarkan isi idle dan navigasi tab Notch

- **Rencana LITE:** 1) pusatkan label tanggal dan indikator pada slot idle 30 px serta bentuk panel terbuka menjadi persegi panjang bersudut bulat; 2) ganti glyph Control dengan garis vektor berwarna tema dan tambahkan scroll pada tombol tab; 3) jalankan pemeriksaan Slint/Rust, smoke Windows, dan sinkronkan catatan modul.
- **Hasil:** indikator ring, visualizer, Shelf, chevron, tanggal, dan lonceng memakai acuan vertikal yang sama. Panel expand memakai surface rounded 20 px. Scroll turun/naik pada tab memilih tab berikut/sebelumnya melalui callback yang sama dengan klik, dengan jeda 180 ms antarlangkah.
- **Verifikasi:** `cargo check --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (41/41), dan `git diff --check` PASS. Dua warning Clippy yang telah ada tetap muncul pada `audio.rs` dan `weather.rs`. Instans uji Windows dengan APPDATA terisolasi memperlihatkan ikon/tanggal/lonceng idle sejajar, panel membulat, ikon Control jelas, serta scroll Control→Media→Calendar; aplikasi keluar dengan kode 0. Agen QA independen tidak dapat dijalankan karena kuota alatnya habis.
- **Checkpoint:** `f3d712b`, `f91bcec`. Tidak ada IPC, event, setting, dependency, Win32, atau kontrak window baru.

### `#029` — `[2026-12-19]` Fase B2: taskbar lease dan recovery

- **Hasil fase:** tambah snapshot primary/secondary, marker Tauri-compatible, lease RAII, pemulihan stale marker, watchdog child dengan pemeriksaan PID, dan restore verification di `ethra-win32::taskbar`.
- **Verifikasi:** `cargo check --locked -p ethra-app`, Clippy Win32 all-targets, tes Win32 (81/81), dan `git diff --check` PASS. Satu warning Clippy lama di `audio.rs:143`.
- **Batas:** API belum dipanggil oleh host; unit test tidak menyembunyikan taskbar. Checkpoint kode `c46ce85`.

### `#029` — `[2026-12-19]` Fase B3–D: watchdog, takeover Dock dan QA

- **Hasil:** dispatch `--taskbar-watchdog` sebelum renderer; Dock mengambil mutex `BloomSingleInstance`, memvalidasi konfigurasi satu monitor/fixed/left/primary, mendaftarkan AppBar setelah HWND siap, lalu menyembunyikan taskbar setelah marker+watchdog aktif. Shutdown melepas AppBar dan memulihkan taskbar; konfigurasi unsupported fallback ke taskbar native.
- **QA software:** `cargo check --locked -p ethra-app`, Clippy all-targets, `cargo test --locked -p ethra-app` (53/53); Clippy Win32 dan `cargo test --locked -p ethra-win32` (81/81); `cargo build --locked -p ethra-app`; `git diff --check` PASS. Dua warning Clippy lama di `audio.rs:143` dan `weather.rs:169`.
- **Smoke Windows dengan APPDATA sementara:** normal close dan force-kill memulihkan taskbar visible ke bounds snapshot `0,0,48,1200` serta menghapus marker. Konflik mutex membuat proses Dock keluar status 1 sebelum marker dibuat; taskbar tetap visible.
- **QA independen:** PASS. Batas: smoke memakai satu monitor; mode smart/peek, multi-monitor, DPI stress dan failure injection Explorer belum diuji. Checkpoint integrasi `946a0f6`; finalisasi docs tercatat di checkpoint Fase D.
