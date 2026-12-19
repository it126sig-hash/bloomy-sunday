# #028 (2026-12-19) — Log progres dan debugging: Dock Slint mandiri

- **Urutan plan:** `#028`
- **Tanggal mulai:** 2026-12-19
- **Base commit:** `9978e7e`
- **Modul/surface:** `dock` / `slint-migration`
- **Mode tugas:** `REFACTOR` / `FULL`
- **Status keseluruhan:** `IN_PROGRESS` — Dock Slint mandiri dengan data nyata, aksi dasar, QA software PASS; taskbar takeover dan parity 5A–5D masih tersisa.
- **Plan:** [implementation_plan-028-dock-slint-start.md](../implementation_plan-028-dock-slint-start.md)

## 1. Tujuan dan keputusan

1. Bangun `ethra-app --dock` sebagai aplikasi Slint mandiri, tanpa hybrid Dock dengan Tauri.
2. Slice awal memakai data pin/window nyata tetapi tidak mengambil alih taskbar Windows atau mendaftarkan AppBar Dock.
3. Pertahankan schema `AppInfo` dan `pinned_apps.json` Tauri serta format setting `bloom-*` yang sudah ada.
4. Tunda 5B–5D dan takeover taskbar ke rencana berikutnya dengan gerbang terpisah.

### Kontrak data hasil audit Fase A

- Tauri `save_pinned_apps`/`load_pinned_apps` menggunakan `app.path().app_config_dir()/pinned_apps.json`, bukan path settings bersama. Identifier di `src-tauri/tauri.conf.json` adalah `com.sehaz.bloom`; pada Windows saat ini file berada di `%APPDATA%/com.sehaz.bloom/pinned_apps.json` (path ada, isi file pengguna tidak dibaca pada audit ini).
- Payload adalah JSON array `ethra-core::types::AppInfo`; field wajib `name`, `path`, `icon`, `is_running`, `hwnd`, `executable`, `all_hwnds`; tiga field profile bersifat opsional. Save lama menolak overwrite jika isi yang ada invalid dan menulis secara atomik.
- Default Tauri bila file hilang/tidak valid: File Explorer, Microsoft Edge, Notepad, Settings. Implementasi Slint harus menolak overwrite file invalid, dan tidak boleh menganggap file invalid sama dengan file kosong saat menyimpan.
- `appIdentity` menyertakan path ternormalisasi, nama untuk browser host/PWA, dan profile ID/name bila ada. Nama key `bloom-dock-*` dan nilainya tetap string sesuai `SETTINGS.md`.
- Dock Tauri tetap pemilik taskbar/AppBar saat berjalan. Dock Slint awal tidak menyembunyikan taskbar atau memasang hook Win+1..9; jalankan smoke dengan APPDATA fixture terisolasi bila menulis pin.

## 2. Pelacak progres per fase

| Fase | Lingkup | Agen | Status | Checkpoint commit | Catatan |
|---|---|---|---|---|---|
| A | Kontrak data dan batas proses | Orchestrator | DONE | `cd83806` | Audit path/schema pin, roadmap tanpa hybrid |
| B1 | Shell Dock Slint UI | bloom-frontend | DONE | `3cc094c` | Tanpa taskbar takeover |
| B2 | Host CLI dan bridge fixture | bloom-rust | DONE | `95eb072` | WM_CLOSE Dock exit 0 |
| C1 | Model identitas | bloom-rust | DONE | `316ecf0` | Tes browser/PWA/profile |
| C2 | Penyimpanan pin | bloom-rust | DONE | `6e0147e` | Schema kompatibel dan atomic write |
| D1a | Pengelompokan window murni | bloom-rust | DONE | `fc66ed6` | Browser/PWA/profile dan HWND unik |
| D1b | Enumerasi window native | bloom-rust | DONE | `03cb67c` | Filter/AUMID/profil dasar |
| D1c | Bridge data window ke UI | bloom-rust | DONE | menunggu commit | Pin + window live; worker 1 detik |
| D2 | Fokus dan launch | Orchestrator | DONE | menunggu commit | Fokus window tunggal, launch, buka Settings |
| D3 | Pin/unpin dan indikator | Orchestrator | DONE | menunggu commit | Simpan/hapus pin kompatibel |
| E | QA software dan docs tahap awal | Orchestrator | DONE | `3f8617e` | Workspace gates PASS; taskbar takeover belum dikerjakan |
| F | Koreksi orientasi dan posisi rail Dock | Orchestrator | DONE | `2acbeee` | Rail vertikal setinggi monitor, di tepi kiri |

## 3. Log progres dan debugging

### 2026-12-19 Fase A — kontrak awal

- **File:** plan #028, roadmap migrasi, work doc ini.
- **Temuan:** path pin Tauri berbeda dari `%APPDATA%/bloom/settings.json`; file pin pengguna ada di `%APPDATA%/com.sehaz.bloom/pinned_apps.json`. Audit hanya memeriksa keberadaan, tanpa membaca atau mengubah konten.
- **Verifikasi:** `git diff --cached --check` dan inspeksi stage PASS. **Commit:** `cd83806`.

### 2026-12-19 Fase B1 — UI shell Dock

- **File:** `ui/windows/dock.slint`, `ui/windows/app.slint`.
- **Hasil:** `DockWindow` mengekspor model `DockEntry` serta callback activate, toggle pin, dan close untuk bridge Rust.
- **Verifikasi:** `cargo check --locked -p ethra-app` dan `git diff --check` PASS. **Commit:** `3cc094c`.

### 2026-12-19 Fase B2 — host CLI dan lifecycle shell

- **File:** `crates/ethra-app/src/main.rs`, `crates/ethra-app/src/dock.rs`.
- **Temuan:** smoke dengan `Start-Process -WindowStyle Hidden` memilih HWND winit tanpa judul untuk `CloseMainWindow`, sehingga tidak menguji Dock. Launch langsung menghasilkan HWND `Bloom Dock`; `WM_CLOSE` pada HWND itu keluar dengan kode 0.
- **Verifikasi:** check/Clippy/build dan 49 tes `ethra-app` PASS; taskbar asli tetap visible. **Commit:** `95eb072`.

### 2026-12-19 Fase C1 — aturan identitas aplikasi

- **File:** `crates/ethra-core/src/dock.rs`, `crates/ethra-core/src/lib.rs`.
- **Hasil:** identitas dan fuzzy match pin/running app mencakup browser PWA/profile, AUMID, shortcut, dan executable.
- **Verifikasi:** check/Clippy dan 62 tes `ethra-core` PASS; diff-check PASS. **Commit:** `316ecf0`.

### 2026-12-19 Fase C2 — penyimpanan pin kompatibel

- **File:** `crates/ethra-core/src/dock.rs`, `crates/ethra-core/src/settings.rs`.
- **Hasil:** load/save pin ke path Tauri dengan empat default saat file hilang; file rusak menolak overwrite; penulisan memakai lock dan atomic rename.
- **Verifikasi:** check/Clippy dan 65 tes `ethra-core` PASS; fixture menjaga file pin pengguna. **Commit:** `6e0147e`.

### 2026-12-19 Fase D1a — grouping window murni

- **File:** `crates/ethra-core/src/dock.rs`.
- **Hasil:** urutan grup tetap, HWND unik, dua PWA terpisah, dan toggle profil menentukan split/merge browser.
- **Verifikasi:** check/Clippy dan 69 tes `ethra-core` PASS; diff-check PASS. **Commit:** `fc66ed6`.

### 2026-12-19 Fase D1b — enumerator Dock native

- **File:** `crates/ethra-win32/src/dock_windows.rs`, `crates/ethra-win32/src/lib.rs`.
- **Hasil:** enumerasi Z-order memfilter shell/window tersembunyi dan membaca AUMID serta profile ID browser. Nama ramah Start menu dan avatar/nama profil dari Local State masih gap paritas visual.
- **Verifikasi:** check/Clippy dan 76 tes `ethra-win32` PASS; diff-check PASS. **Commit:** `03cb67c`.

### 2026-12-19 Fase D1c — bridge data live ke Dock

- **File:** `crates/ethra-app/src/dock.rs`, `crates/ethra-app/src/dock_model.rs`, `crates/ethra-app/src/main.rs`.
- **Hasil:** pin diurutkan lebih dulu, window aktif dikelompokkan dan dicocokkan, ikon RGBA tampil; worker refresh per detik mengirim snapshot terbaru ke event loop dan berhenti saat window ditutup. Aksi activate/pin masih placeholder untuk D2/D3.
- **Verifikasi:** `cargo check --locked -p ethra-app`, Clippy all-targets, 51 tes, dan diff-check PASS. Smoke menemukan HWND `Bloom Dock` terlihat, `WM_CLOSE` keluar kode 0, taskbar asli terlihat. **Commit:** menunggu checkpoint.

### 2026-12-19 Fase D2/D3 — aksi dasar Dock

- **File:** `crates/ethra-app/src/dock.rs`.
- **Hasil:** klik item aktif memanggil fokus window; item tidak aktif meluncurkan aplikasi dan pin Settings membuka `--settings`. Tombol pin menyimpan/removes pin sambil membersihkan HWND/status runtime pada data yang ditulis.
- **Batas:** klik aktif belum mengimplementasikan toggle minimize/siklus multi-window; PWA/profile-specific launch, Add App, context menu, preview/reorder, taskbar/AppBar takeover, extras dan quick panels tetap belum dikerjakan.
- **Verifikasi:** `cargo check --locked -p ethra-app`, Clippy all-targets, 51 tes, dan diff-check PASS. **Commit:** menunggu checkpoint.

### 2026-12-19 Fase E — QA software awal

- **File:** seluruh workspace Slint terverifikasi; gate menjalankan `cargo check --locked --workspace`, `cargo clippy --locked --workspace --all-targets`, `cargo test --locked --workspace`, dan `git diff --check`.
- **Hasil:** seluruh gate PASS; 51 tes `ethra-app`, 69 `ethra-core`, 76 `ethra-win32`, dan tes Overlay lulus. Dua warning Clippy lama tetap pada `ethra-win32/src/audio.rs:143` dan `ethra-app/src/weather.rs:169`.
- **Batas:** QA manual takeover taskbar/AppBar, restart/crash recovery, multi-monitor/DPI, preview/reorder, tray/extras dan quick panels belum masuk slice ini.

### 2026-12-19 Fase F — koreksi orientasi dan posisi Dock

- **Temuan dari smoke pengguna:** Dock tampil horizontal di tengah; acuan pengguna meminta taskbar vertikal yang melekat pada sisi kiri layar.
- **File:** `ui/windows/dock.slint`, `crates/ethra-app/src/dock.rs`.
- **Perbaikan:** UI menjadi rail ikon vertikal; window diatur selebar 64 logical px dan setinggi monitor utama, diposisikan pada koordinat kiri/atas monitor serta ditaruh topmost tanpa aktivasi. Startup memosisikan ulang sesudah Winit selesai agar default centered tidak menang.
- **Smoke Windows:** `cargo run --locked -p ethra-app -- --dock` menampilkan window `Bloom Dock` sebagai rail ikon vertikal rata di tepi kiri, sepanjang layar; taskbar tetap terlihat. Jendela uji ditutup setelah pemeriksaan.
- **Verifikasi:** `cargo check --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (51/51), dan `git diff --check` PASS. Clippy hanya melaporkan dua warning lama pada `ethra-win32/src/audio.rs:143` dan `ethra-app/src/weather.rs:169`. **Checkpoint:** `2acbeee`.
- **QA independen:** `bloom-qa` PASS; caller/contract tidak berubah, tidak ada warning Clippy baru di Dock, `git show --check` PASS. Checklist manual tersisa: monitor sekunder dan DPI berbeda.
- **Batas:** monitor selain primary, DPI berbeda, dan takeover AppBar/taskbar belum menjadi bagian tahap ini.

## 4. Ringkasan file final

- `implementation_plan-028-dock-slint-start.md`, `docs/slint-migration-plan.md`, `docs/2026-12-19-028-dock-slint-start.md`, `docs/work-log.md`, `docs/modules/dock/MODULE.md`, `docs/code-inventory.md`.
- `ui/windows/app.slint`, `ui/windows/dock.slint`.
- `crates/ethra-app/src/main.rs`, `crates/ethra-app/src/dock.rs`, `crates/ethra-app/src/dock_model.rs`.
- `crates/ethra-core/src/lib.rs`, `crates/ethra-core/src/dock.rs`, `crates/ethra-core/src/settings.rs`.
- `crates/ethra-win32/src/lib.rs`, `crates/ethra-win32/src/dock_windows.rs`.
