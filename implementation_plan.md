---
UserFacing: true
RequestFeedback: true
Summary: Plan modular untuk migrasi window Notch dan Caelestia ke Slint, termasuk media, cuaca, kalender, notifikasi, Shelf, AppBar, dan QA.
---

# Plan Migrasi Slint — Notch / Main Window

## 1. Identitas Plan

- **Tanggal Plan Awal:** `2026-12-12`
- **Urutan Plan Awal:** `#002`
- **Tanggal Eksekusi:** `2026-12-17`
- **Urutan Eksekusi:** `#014` (melanjutkan scope #002)
- **Modul/Surface:** `notch`
- **Mode & Tier:** `REFACTOR` | `FULL`
- **Rujukan roadmap:** [`docs/slint-migration-plan.md`](docs/slint-migration-plan.md), Fase 4
- **Rujukan inventaris:** [`docs/code-inventory.md`](docs/code-inventory.md)
- **Path Work Doc setelah persetujuan:** `docs/2026-12-12-002-slint-notch.md`
- **Status:** Disetujui untuk dilaksanakan melalui permintaan user; target crate diperbarui setelah audit workspace 2026-12-17

## 2. Tujuan & Masalah

Migrasikan window `main` (Notch / Dynamic Island / Caelestia Top Panel) dari React + Tauri ke Slint, dengan mempertahankan perilaku dan data pengguna. Cakupan Fase 4 di roadmap mencakup state notch, panel Caelestia, media dan FFT, kalender dan hari libur Indonesia, cuaca, riwayat notifikasi, Shelf beserta preview, drag file dua arah, serta AppBar dan posisi multi-monitor. Implementasi target memakai crate aktual `ethra-core`, `ethra-win32`, `ethra-overlay`, dan `ethra-app`.

Pekerjaan notch bergantung pada hasil migrasi fondasi di Fase 0–3: PoC window Slint/Win32, crate `ethra-core` dan `ethra-win32`, pola EventBus/bridge, serta kesiapan window Settings dan Overlay. Gate software serta smoke manual #003 telah dinyatakan lulus pada 2026-12-17. Notch dibangun di host Slint mandiri `ethra-app`; Tauri/React tetap aplikasi terpisah selama pengembangan dan tidak menjalankan mode hybrid.

## 3. Keputusan yang Perlu Review User

> [!IMPORTANT]
> 1. Asumsi scope: “notch” berarti seluruh Fase 4 pada roadmap, termasuk Caelestia, fitur panel, Shelf drag-in/out, dan AppBar. Bila yang dimaksud hanya UI notch dasar, scope perlu dipersempit sebelum eksekusi.
> 2. Ikuti rekomendasi roadmap untuk MVP: permukaan semi-transparan dengan gradient/border/shadow; tidak membangun live desktop blur pada notch.
> 3. Pertahankan nama dan format nilai settings `bloom-*` yang ada. Migrasi ke bridge/EventBus Slint tidak menambah atau mengganti key kecuali ada kebutuhan yang disetujui setelah inventarisasi implementasi.
> 4. Audit kontrak aktual `ethra-core` / `ethra-win32` pada Fase A; perubahan nama crate/bridge harus mengikuti workspace. Inbound Shelf memakai drop target native yang sudah tersedia bila cocok; outbound OLE ditambahkan sebagai bagian integrasi Shelf.

## 4. Blast Radius

- **Window:** window Tauri `main`/notch diganti `ui/windows/notch.slint`; tidak menambah window baru. UI lain yang berinteraksi dengan notch (terutama Settings untuk pilihan mode/posisi/display/tab) harus mempertahankan kontraknya.
- **Event saat ini:** `visibility-change`, `notch-overlap`, `notch-edge-hover`, `notch-pointer-left`, `notch-close`, `notch-trigger-click`, `splash-done`, `weather-refresh`, `media-update`, notifikasi, dan `shelf-drag-enter/leave/drop`. Migrasi mengubah transport Tauri `app.emit`/`listen` menjadi event/model Slint bertipe lewat bridge; nama/payload semantik dipetakan dan diuji.
- **Perintah saat ini:** notch memakai kontrak window/hit-test/AppBar seperti `set_notch_hovered`, `set_notch_visible`, `update_notch_rect`, `set_notch_open`, `set_window_height`, dan `sync_appbar`; Shelf memakai `setup_shelf_drop`, `shelf_thumbnail`, `shelf_open`, `shelf_prune`, dan `shelf_drag_icon`. Implementasi Slint memanggil API Rust langsung melalui bridge, tanpa mempertahankan lapisan Tauri IPC.
- **AppBar caller blast radius:** CodeGraph menelusuri `sync_appbar` → `reconcile_main_appbar` → `set_main_appbar_reservation`. Jalur ini juga menyinkronkan Dock dan overlay; perubahan harus menjaga perilaku kedua surface tersebut.
- **Settings yang dipertahankan:** `bloom-notch-mode`, `bloom-notch-position`, `bloom-notch-display`, `bloom-notch-edge-delay`, `bloom-notch-hover-expand`, `bloom-notch-remember-tab`, `bloom-notch-default-tab`, `bloom-notch-trigger-indicator`, `bloom-notch-trigger-indicator-width`, `bloom-notch-trigger-indicator-height`, `bloom-notch-last-tab`, weather enabled/city/lat/lon/cache, `bloom-shelf-persist`, notch shadow keys, dan `bloom-low-battery-threshold`. Daftar final harus dicocokkan dengan `SETTINGS.md` sebelum implementasi.
- **Invarian runtime:** semua worker/hook mengirim pembaruan ke UI lewat event loop Slint; listener/subscription dihentikan saat shutdown. FFT dibatasi sekitar 30–60 FPS ketika media aktif dan notch terbuka. Setiap pergantian mode atau jalur keluar tetap melepaskan AppBar dan memulihkan taskbar bila berlaku. Uji development menggunakan `BLOOM_DEV_KEEP_TASKBAR=1`.

## 5. File Inventory

### Frontend lama (`src/`) yang diganti

| File | Peran / target migrasi |
|---|---|
| `src/App.tsx`, `src/App.css`, `index.html`, `src/main.tsx` | Orkestrasi dan tampilan notch → `ui/windows/notch.slint` + `crates/ethra-app/src/bridge/notch.rs` |
| `src/components/CaelestiaTopPanel.tsx`, `.css` | Top panel dan tab → `ui/panels/caelestia_top_panel.slint` dan panel modular |
| `src/components/NotchCalendar.tsx` | Kalender → `ui/panels/calendar_panel.slint` |
| `src/components/ShelfTypeIcon.tsx` | Ikon tipe file → komponen Slint / SVG lokal |
| `src/utils/indonesiaHolidays.ts` | Hari libur → `crates/ethra-core` |
| `src/hooks/useWeather.ts` | Cuaca async/cache → worker Rust di `ethra-core` dan model bridge |

### Backend lama (`src-tauri/`) dan target

| File saat ini | Peran / target migrasi |
|---|---|
| `src-tauri/src/services.rs`, `commands.rs`, `main.rs`, `state.rs`, `types.rs`, `utils.rs` | Hook, posisi, visibility, AppBar, settings, event dan setup window → `crates/ethra-win32`, `crates/ethra-core`, `crates/ethra-app/src/windows.rs` dan `bridge/notch.rs` sesuai pemisahan domain Fase 1 |
| `src-tauri/src/shelf.rs`, `shelf_preview.rs` | Drop target, preview, open/prune → `crates/ethra-win32` / `crates/ethra-core` dan bridge Shelf |
| `src-tauri/src/notifications.rs` | Riwayat toast Windows → `crates/ethra-win32` dan bridge/model notch |

### Target Slint baru

`ui/windows/notch.slint`; `ui/panels/caelestia_top_panel.slint`, `calendar_panel.slint`, `media_widget.slint`, `weather_widget.slint`, `notification_panel.slint`, `shelf_panel.slint`; komponen/asset seperlunya; `crates/ethra-app/src/bridge/notch.rs` (dan modul bridge terpisah hanya bila pemisahan panel memerlukannya). File aktual tiap fase dibatasi 1–4 dan disesuaikan dengan layout workspace hasil Fase 0–3.

## 6. Perubahan & Kontrak Publik

- Tidak ada command Tauri baru karena target notch tidak lagi menggunakan Tauri. API domain Rust dipanggil melalui bridge Slint; daftar command Tauri lama menjadi checklist pemetaan fungsi dan hasil, bukan kontrak runtime target.
- Petakan event Tauri terkait notch/media/cuaca/notifikasi/Shelf ke event bertipe atau model UI. Perbarui call sites lama hanya sebagai bagian cutover Fase 4 setelah target baru terverifikasi.
- Jaga format settings `%APPDATA%/bloom/settings.json` dan seluruh key `bloom-*` yang ada. Tidak menambah key untuk preferensi visual/panel tanpa kebutuhan yang teridentifikasi dan pembaruan `SETTINGS.md`.
- Shelf drag-in mempertahankan penerimaan file dan teks; drag-out memakai Win32 OLE `DoDragDrop` dengan `CF_HDROP`, bukan plugin Tauri. Pastikan registrasi drop target mengikuti lifecycle HWND Slint dan dilepas dengan aman.
- AppBar notch tetap menghormati mode notch, posisi, display target, DPI/scale, multi-monitor, overlap, dan cleanup. Jangan mengubah perilaku Dock/Overlay yang berbagi `sync_appbar` tanpa pemeriksaan regresi.
- Tidak ada perubahan capability/CSP Tauri yang diperlukan untuk UI Slint; dependensi Win32 baru atau perubahan crate workspace harus konsisten dengan hasil fase migrasi sebelumnya.

## 7. Fase Eksekusi Kecil

Semua fase berikut berjalan setelah persetujuan bersyarat user dan dependency gate #003 lulus. Setiap fase memiliki checkpoint commit terisolasi setelah exit criteria lulus.

| Fase | Lingkup & subset file (target 1–4) | Agen | Exit criteria → verifikasi | Checkpoint |
|---|---|---|---|---|
| **A — Dependency & kontrak notch** | Audit gate #003, crate/event/settings/window contracts, legacy callers dan keputusan no-hybrid; sesuaikan plan ke struktur aktual (maks. 4 dokumen) | `bloom-explorer` + Orchestrator | Gate software/manual #003 selesai; inventaris kontrak dan blast radius tercatat; tidak ada perubahan kode | `docs(notch): [Fase A] selaraskan target migrasi` |
| **B — Root window & state dasar** | `crates/ethra-app/src/main.rs`, `crates/ethra-app/src/notch.rs`, `ui/windows/app.slint`, `ui/windows/notch.slint` (maks. 4) | `bloom-rust` (Slint host bridge dan `.slint`) | `cargo check --locked -p ethra-app`, `git diff --check`; jalur `--notch` mandiri, collapsed/expanded, pemilih tab dan event loop aman; verifikasi visual menyusul smoke manual | `feat(notch): [Fase B] bangun shell notch` |
| **C1 — Tab dasar & kalender** | `Cargo.toml`, `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint`, `ui/panels/calendar_panel.slint` (maks. 4) | `bloom-rust` (Slint host + `.slint`) | `cargo check/test --locked -p ethra-app`; tab legacy dan kalender Senin-pertama, navigasi, pilihan tanggal, hari libur baseline tampil | `feat(notch): [Fase C1] migrasikan kalender` |
| **C2 — Waktu, tanggal & tab tersimpan** | `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint`, `ui/panels/calendar_panel.slint`, `SETTINGS.md` (maks. 4) | `bloom-rust` lalu Orchestrator docs | Kalender menampilkan waktu/tanggal lokal; format 12/24 jam dan tab default/terakhir mengikuti settings lama; key string terdokumentasi; check/test `ethra-app` | `feat(notch): [Fase C2] lengkapi konteks Caelestia` |
| **C3 — Kalender dan daftar tugas** | `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint`, `ui/panels/calendar_panel.slint`, `SETTINGS.md` (maks. 4) | `bloom-rust` (Slint host + `.slint`) lalu Orchestrator docs | Daftar tugas dapat dibuat/ditandai/dihapus dan tersimpan sebagai string JSON pada key terdokumentasi; legacy localStorage dimigrasikan satu kali sebelum cutover Fase I; check/test `ethra-app` | `feat(notch): [Fase C3] persistensikan kalender` |
| **D1 — Layanan cuaca** | `Cargo.toml`, `crates/ethra-app/src/weather.rs`, `crates/ethra-app/src/main.rs` (maks. 3) | `bloom-rust` | Klien HTTPS WinHTTP berbatas waktu, model cuaca/WMO dan parsing cache/settings; unit test; check crate | `feat(notch): [Fase D1] tambahkan layanan cuaca` |
| **D2 — Bridge runtime cuaca** | `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint` (maks. 2) | `bloom-rust` lalu Orchestrator | Cache lama dimuat; fetch awal/periodik berlangsung di worker; model cuaca sampai ke UI tanpa memblokir event loop; check/test crate | `feat(notch): [Fase D2] hubungkan layanan cuaca` |
| **D3 — Widget cuaca** | `ui/panels/calendar_panel.slint`, `ui/panels/weather_widget.slint` (maks. 2) | `bloom-frontend` lalu Orchestrator | Temperatur, kondisi, lokasi, unit, loading/error/cache dan refresh manual terlihat; seluruh key cuaca yang dipakai telah tercantum di `SETTINGS.md`; build/check/test workspace | `feat(notch): [Fase D3] tampilkan widget cuaca` |
| **E1 — Service SMTC** | `Cargo.toml`, `crates/ethra-win32/src/lib.rs`, `crates/ethra-win32/src/media.rs` (maks. 3) | `bloom-rust` | Enumerasi/sumber terpilih, playback/seek controls, metadata, artwork terbatas ukuran; API sinkron aman hanya di worker; unit test/check `ethra-win32` | `feat(notch): [Fase E1] tambahkan service media` |
| **E2 — Bridge dan panel media** | `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint`, `ui/panels/media_widget.slint` (maks. 3) | `bloom-rust` lalu Orchestrator UI | Media snapshot dan controls berjalan di thread kerja; panel menampilkan judul/artwork, progress/seek, play/pause/next/previous dan sumber aktif; check/test app | `feat(notch): [Fase E2] migrasikan panel media` |
| **E3 — Visualizer loopback FFT** | `crates/ethra-win32/src/audio.rs`, `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint`, `ui/panels/media_widget.slint` (maks. 4) | `bloom-rust` lalu Orchestrator UI | Capture loopback hanya aktif saat media bermain dan notch terbuka; 8 band diperbarui 30–60 FPS; pause/close melepas beban; fungsi FFT murni dites; workspace check/test | `feat(notch): [Fase E3] tambahkan visualizer audio` |
| **F — Notifikasi** | `ui/panels/notification_panel.slint`, model/bridge notifikasi dan badge (maks. 4) | `bloom-rust` lalu `bloom-frontend` | Riwayat, unread, clear/remove/open app sesuai kontrak Windows; subscription bersih saat panel/window berhenti; check/test workspace | `feat(notch): [Fase F] migrasikan panel notifikasi` |
| **G — Shelf UI & aksi** | `ui/panels/shelf_panel.slint`, model bridge dan komponen ikon/preview (maks. 4; pecah G1/G2 jika melebihi) | `bloom-rust` lalu `bloom-frontend` | Maksimum item, persistensi, thumbnail, copy/open/prune dan state seleksi bekerja; check/test workspace | `feat(notch): [Fase G] migrasikan Shelf dan preview` |
| **H — Drag-and-drop & AppBar** | Subfase H1 Shelf OLE inbound/outbound (`ethra-win32` drag target/drag source + bridge, maks. 4); H2 AppBar/monitor/HWND integration (`windows.rs`, domain Win32, bridge, maks. 4) | `bloom-rust` | Drop file Explorer→Shelf dan Shelf→aplikasi bekerja; AppBar reservation/cleanup benar pada mode/display/scale; check/clippy/test workspace serta inspeksi dampak Dock/Overlay | `feat(notch): [Fase H] sambungkan drop dan AppBar` |
| **I — Cutover, QA & dokumentasi** | Paling banyak 4 file per subfase; hapus entry React `main` hanya setelah parity notch terverifikasi, lalu docs `docs/modules/notch/MODULE.md`, `docs/code-inventory.md` bila perlu, work doc dan `docs/work-log.md` | `bloom-frontend`, `bloom-qa`, `bloom-docs` | Audit caller/EventBus/settings, workspace check/clippy/test, `git diff --check`, checklist manual Windows lulus; tidak ada regression Dock/Overlay/taskbar/AppBar | `docs(notch): [Fase I] finalisasi migrasi notch` |

## 8. Strategi QA & Dokumentasi

### Gerbang otomatis

- Untuk tiap fase: `cargo check --workspace`, `cargo test --workspace`, dan `git diff --check`; gunakan `cargo clippy --workspace --all-targets` minimal pada QA akhir dan fase Win32.
- Audit call graph / caller setelah pemindahan simbol, kontrak EventBus dan subscription lifecycle, semua settings notch/weather/Shelf, serta blast radius `sync_appbar` ke Dock/Overlay.
- Periksa tidak ada jalur shutdown/mode-change yang membiarkan AppBar terdaftar atau taskbar tersembunyi. Gunakan `BLOOM_DEV_KEEP_TASKBAR=1` selama pengembangan.

### Checklist manual Windows 11

1. Uji collapsed/expanded, trigger, klik/hover/edge, overlap, pointer-leave, pin/open, dan animasi pada DPI 100%/150% serta beberapa monitor.
2. Uji mode notch/top-panel, target display/posisi, reservasi ruang AppBar, pergantian mode dan penutupan aplikasi; pastikan Dock/Overlay tetap berfungsi.
3. Putar/jeda media dan amati controls, artwork, source, FFT, dan penggunaan CPU saat notch tertutup.
4. Uji cuaca dengan cache/error/refresh, kalender dan tanggal merah, serta notifikasi open/remove/clear.
5. Uji Shelf persistensi, preview/open/prune, drag-in dari Explorer dan drag-out ke Explorer/browser.
6. Uji restart/quit/crash-recovery terkait taskbar/AppBar sesuai safety invariant.

### Docs setelah QA PASS

- Buat `docs/modules/notch/MODULE.md` berisi batas modul, bridge/event/settings, inventory file, invariant dan Change Log.
- Perbarui `docs/code-inventory.md` bila file, crate, event atau struktur window berubah signifikan.
- Finalisasi `docs/2026-12-12-002-slint-notch.md` dan tambahkan `#002` beserta rincian selesai di `docs/work-log.md`.
- `SETTINGS.md` hanya berubah bila ada key yang ditambah/diubah; desain ini mempertahankan key yang ada.
