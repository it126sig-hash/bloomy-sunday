---
UserFacing: true
RequestFeedback: true
Summary: Lanjutkan migrasi Dock dengan AppBar vertikal kiri serta takeover taskbar yang memiliki restore normal dan crash watchdog.
---

# Rencana lanjutan Dock: AppBar kiri dan pemulihan taskbar

## 1. Identitas

- **Tanggal plan:** `2026-12-19`
- **Urutan plan:** `#029` (melanjutkan #028 di `docs/work-log.md`)
- **Modul/surface:** `dock` / `slint-migration`
- **Mode dan tier:** `FEATURE` / `FULL`
- **Work doc:** `docs/2026-12-19-029-dock-taskbar-takeover.md`
- **Base commit:** `445274e`
- **Cakupan:** AppBar Dock vertikal kiri dan hide/restore taskbar untuk konfigurasi yang telah didukung, dengan watchdog crash. Smart/peek visibility dan 5B–5D tetap di luar tahap ini.

## 2. Tujuan dan masalah

`ethra-app --dock` kini menampilkan rail kiri, tetapi belum mengurus AppBar atau taskbar asli. Fase ini membuat Dock menjadi pemilik AppBar pada sesi standalone dan menyembunyikan taskbar hanya setelah guard pemulihan siap. Normal close harus melepas AppBar dan memulihkan posisi/visibilitas/state taskbar; force-kill harus dipulihkan watchdog independen.

Mode/konfigurasi yang belum bisa dilayani dengan aman (termasuk smart/peek, edge selain kiri, dan multi-monitor bila belum ada Dock pada tiap monitor) harus gagal aman: tampilkan Dock tanpa menyembunyikan taskbar atau tolak takeover dengan pesan yang jelas.

## 3. Keputusan dan asumsi

> [!IMPORTANT]
> 1. Gunakan kontrak marker `%APPDATA%/com.sehaz.bloom/taskbar_hidden.flag` yang kompatibel dengan Tauri, tetapi jangan sentuh marker saat host Tauri masih memegang mutex `BloomSingleInstance`.
> 2. Ambil satu fase pertama yang mendukung konfigurasi `fixed` + `left` + monitor primary/satu monitor. Konfigurasi lain mempertahankan taskbar Windows sampai perilaku AppBar/visibility yang sesuai tersedia.
> 3. Start watchdog dan tulis snapshot taskbar sebelum hide. Jika salah satu prasyarat, AppBar, atau hide gagal, batalkan AppBar dan tinggalkan/pulihkan taskbar visible.
> 4. Smoke force-kill dilakukan hanya setelah build, unit tests, dan normal-close smoke lulus; verifikasi taskbar kembali sebelum melanjutkan.

## 4. Blast radius dan kontrak

- **Rust:** perluas `ethra-win32::appbar::NotchAppBar` dengan owner Dock yang mendukung ABE_LEFT dan reservasi lebar; tambah taskbar lease, marker snapshot, restore, dan helper watchdog. `ethra-app` dispatch watchdog sebelum renderer, mengunci `BloomSingleInstance`, membaca settings, dan mengatur lifecycle owner Dock.
- **Legacy Tauri:** `src-tauri/src/utils.rs` tetap pemilik fungsi yang sudah dipakai 15 jalur legacy. Jangan mengubah handler, event, startup, atau API Tauri pada plan ini; marker harus tetap kompatibel dan owner PID/mutex mencegah dua host memodifikasi taskbar bersamaan.
- **Settings:** baca string `bloom-dock-enabled`, `bloom-dock-mode`, `bloom-dock-position`, `bloom-dock-display`, dan `bloom-scale`. Tidak menambah key.
- **Window/event/IPC:** hanya window Slint `--dock`; tidak ada IPC, event, atau perubahan webview Tauri.
- **Safety invariant:** satu owner Bloom; AppBar terdaftar sebelum taskbar disembunyikan; marker + watchdog hidup sebelum hide; restore primary dan semua secondary taskbar diverifikasi; marker dihapus hanya setelah restore terverifikasi; RAII drop tetap mencoba cleanup.

## 5. File inventory

### Rust backend

- `crates/ethra-win32/src/appbar.rs` — RAII AppBar Dock dengan sisi kiri dan reservation.
- `crates/ethra-win32/src/taskbar.rs` — snapshot/marker, hide/restore, watchdog, dan tes murni.
- `crates/ethra-win32/src/lib.rs` — ekspor modul taskbar.
- `crates/ethra-app/src/main.rs` — dispatch `--taskbar-watchdog` sebelum renderer dan guard mutex single-instance untuk mode Dock.
- `crates/ethra-app/src/dock.rs` — settings, monitor validation, AppBar/taskbar owner, serta urutan shutdown.

### Frontend

- Tidak ada React/TypeScript atau kontrak HTML yang diubah; window Slint `ui/windows/dock.slint` sudah berupa rail kiri.

## 6. Rencana fase kecil

1. **Fase A — kontrak takeover dan recovery.** Catat marker kompatibel, mutual exclusion Tauri/Slint, kondisi konfigurasi aman, serta exit sequence. `docs/2026-12-19-029-dock-taskbar-takeover.md`. **Gate:** review file plan dan pemeriksaan kontrak CodeGraph; belum ada efek taskbar.
2. **Fase B1 — AppBar Dock RAII.** Perluas AppBar Win32 untuk edge kiri dan lebar reserved; unit test geometri tanpa mengubah Notch. `crates/ethra-win32/src/appbar.rs`. **Gate:** `cargo check/clippy/test --locked -p ethra-win32`; geometri kiri dan release-on-drop.
3. **Fase B2 — taskbar lease dan recovery state.** Tambah snapshot marker, secondary taskbar enumeration, hide/restore verification, stale marker parsing dan RAII. `crates/ethra-win32/src/taskbar.rs`, `crates/ethra-win32/src/lib.rs`. **Gate:** test marker/state/rect dan cargo gates Win32; belum ada runtime hide.
4. **Fase B3 — watchdog process dispatch.** `ethra-app` watchdog mode sebelum renderer, tunggu parent PID, cek marker owner sebelum restore. `crates/ethra-app/src/main.rs`. **Gate:** check/clippy/test app; watchdog smoke simulasi marker dengan fixture tanpa hide taskbar.
5. **Fase C — integrasi host Dock dan fallback aman.** Ambil mutex `BloomSingleInstance`; validasi fixed/left/primary/satu monitor; tampilkan Dock, registrasi AppBar, start watchdog, lalu hide. Shutdown: stop worker, drop AppBar, restore/verifikasi taskbar, kemudian keluar. Jika prasyarat gagal, tetap jalankan Dock dengan taskbar terlihat. `crates/ethra-app/src/dock.rs`, `crates/ethra-app/src/main.rs`. **Gate:** check/clippy/test app dan smoke normal close.
6. **Fase D — QA independen, controlled smoke, dan docs.** Audit invariants/callers; uji normal close dan force-kill/watchdog pada satu monitor; update module, code inventory, work log, dan finalisasi work doc. **Gate:** QA PASS dan taskbar terlihat kembali setelah setiap smoke.

## 7. QA dan batas selesai

- Per fase: `cargo check --locked -p ethra-win32` / `ethra-app`, `cargo clippy --locked -p ... --all-targets`, `cargo test --locked -p ...`, `git diff --check`.
- QA akhir: workspace check/Clippy/test, audit named mutex/marker ownership, semua secondary taskbars dipulihkan, tanpa perubahan kontrak IPC/event/setting.
- Smoke manual satu monitor: Dock `fixed`/`left` menyembunyikan taskbar setelah rail terlihat; close normal melepas AppBar dan memulihkan taskbar; force-kill memicu watchdog dan memulihkan taskbar; marker hilang setelah restore.
- **Tidak dinyatakan selesai:** smart/peek overlap behavior, edge lain, multi-monitor Dock, DPI stress, dan parity fitur 5A selain AppBar/taskbar takeover.
