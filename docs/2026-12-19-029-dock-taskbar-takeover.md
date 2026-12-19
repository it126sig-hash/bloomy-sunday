# #029 (2026-12-19) — Log Progres & Debugging: Dock AppBar dan taskbar takeover

- **Urutan plan:** `#029`
- **Tanggal mulai:** `2026-12-19`
- **Base commit:** `445274e`
- **Modul / surface terkait:** `dock` / `ethra-win32` / `ethra-app`
- **Mode tugas:** `FEATURE` / `FULL`
- **Status keseluruhan:** `COMPLETED`
- **Plan:** [implementation_plan-029-dock-taskbar-takeover.md](../implementation_plan-029-dock-taskbar-takeover.md)

## 1. Tujuan dan keputusan

1. Lanjutkan Dock Slint mandiri dari rail kiri ke AppBar serta taskbar takeover yang aman.
2. Ambil hanya konfigurasi `fixed` + `left` + primary/satu monitor pada tahap awal; konfigurasi lain mempertahankan taskbar.
3. Jaga interoperabilitas marker Tauri dan mutual exclusion `BloomSingleInstance`.
4. Taskbar hanya disembunyikan jika AppBar, marker, dan watchdog sudah siap; restore gagal harus mempertahankan marker agar watchdog bisa mencoba lagi.

## 2. Pelacak progres per fase

| Fase | Lingkup | Agen | Status | Checkpoint commit | Catatan |
|---|---|---|---|---|---|
| A | Eksplorasi, kontrak dan rencana | Orchestrator + bloom-explorer | DONE | `e87fa41` | Kontrak owner/mutex/marker; belum ada efek taskbar |
| B1 | AppBar Dock kiri RAII | bloom-rust | DONE | `95fb3cf` | Geometry test; Notch tidak berubah |
| B2 | Taskbar lease, marker dan recovery | bloom-rust | DONE | `c46ce85` | Snapshot primer/sekunder, watchdog child, marker kompatibel Tauri, stale recovery, dan restore verification |
| B3 | Dispatch watchdog sebelum renderer | bloom-rust | DONE | `635f522` | Dispatch sebelum renderer; argumen PID/path tervalidasi dan dites |
| C | Integrasi Dock, mutex dan shutdown | bloom-rust | DONE | `946a0f6` | Mutex, fallback konfigurasi, AppBar setelah HWND siap, takeover + restore normal |
| D | QA independen, smoke, docs | bloom-qa + bloom-docs | DONE | final docs checkpoint | QA PASS; normal close, force-kill, mutex conflict, marker/bounds restore |

## 3. Log progres dan debugging

### 2026-12-19 Fase A — kontrak takeover dan recovery

- **Temuan:** Tauri memakai named mutex `BloomSingleInstance`, marker `taskbar_hidden.flag`, state/rect taskbar primer dan sekunder, serta process watchdog; Tauri akan restore marker saat startup. Dock Slint harus mengambil mutex sebelum memeriksa/memulihkan marker.
- **Keputusan:** hanya fixed/left pada konfigurasi monitor yang dapat dilayani aman; mode/posisi/monitor lain fallback ke taskbar native. Belum ada perubahan taskbar runtime.
- **File:** plan #029 dan work doc ini. QA caller audit dilakukan sebelum implementasi.
- **Verifikasi:** plan dan kontrak dieksplorasi; belum ada build/runtime change. **Checkpoint:** menunggu commit.

### 2026-12-19 Fase B1 — AppBar Dock kiri

- **File:** `crates/ethra-win32/src/appbar.rs`.
- **Hasil:** tambah `DockAppBar` RAII untuk ABE_LEFT, reservasi lebar, bounds hasil pemosisian, validasi input, dan unregister saat drop; `NotchAppBar` tetap tidak berubah.
- **Verifikasi:** `cargo check --locked -p ethra-win32`, Clippy all-targets, `cargo test --locked -p ethra-win32` (77/77), dan `git diff --check` PASS. Satu warning lama di `audio.rs:143`. **Checkpoint:** `95fb3cf`.

### 2026-12-19 Fase B2 — taskbar lease dan recovery state

- **File:** `crates/ethra-win32/src/taskbar.rs`, ekspor `crates/ethra-win32/src/lib.rs`.
- **Hasil:** tambah snapshot posisi dan state AppBar primary/secondary, marker atomik kompatibel dengan format Tauri, lease RAII, stale marker recovery, watchdog child dengan PID guard, hide/restore verification, dan tes parser/rect.
- **Pengaman:** API ini belum dipanggil host saat fase ini; taskbar tidak disembunyikan saat implementasi maupun tes unit.
- **Verifikasi:** `cargo check --locked -p ethra-app` PASS untuk integrasi yang sedang berlangsung; `cargo clippy --locked -p ethra-win32 --all-targets`, `cargo test --locked -p ethra-win32` (81/81), dan `git diff --check` PASS. Satu warning Clippy lama di `audio.rs:143`. **Checkpoint:** `c46ce85`.

### 2026-12-19 Fase B3 — dispatch watchdog sebelum renderer

- **File:** `crates/ethra-app/src/main.rs`.
- **Hasil:** argumen `--taskbar-watchdog <pid> <marker>` di-parse dan dijalankan sebelum OLE/renderer; parser menolak argumen hilang/ekstra dan mempertahankan marker path berspasi.
- **Verifikasi:** check/Clippy/test `ethra-app` lulus; dua tes watchdog baru lulus. Warning lama hanya di `audio.rs:143` dan `weather.rs:169`. **Checkpoint:** `635f522`.

### 2026-12-19 Fase C — integrasi owner Dock dan shutdown

- **File:** `crates/ethra-app/src/dock.rs`, `crates/ethra-win32/src/{appbar,taskbar,window}.rs`.
- **Urutan:** mutex Bloom didapat sebelum stale recovery; konfigurasi dibatasi ke satu monitor/fixed/left/primary; timer event-loop menunggu HWND; AppBar dipasang sebelum marker+watchdog dibuat dan taskbar disembunyikan. Shutdown menghentikan worker, melepas AppBar, memulihkan taskbar dan memastikan marker hilang.
- **Fallback:** smart/peek, edge/display yang tidak didukung, multi-monitor, HWND/AppBar/hide failure mempertahankan taskbar native. Jika rollback hide tidak tuntas, Dock keluar agar watchdog menyelesaikan restore.
- **Verifikasi:** check/Clippy/test lengkap `ethra-app` dan `ethra-win32` PASS (53/53 dan 81/81); build `ethra-app` PASS. Dua warning Clippy pre-existing di `audio.rs:143` dan `weather.rs:169`.
- **Smoke Windows terisolasi:** Dock tampil sebagai rail kiri; marker `abstate=0` merekam bounds `0,0,48,1200`; taskbar invisible saat Dock berjalan. Close normal menghapus marker dan memulihkan taskbar visible/bounds. Force-kill owner memicu watchdog yang menghapus marker dan memulihkan taskbar visible/bounds dalam 12 detik. Saat mutex `BloomSingleInstance` ditahan proses lain, Dock keluar dengan status 1 sebelum marker dibuat; taskbar tetap terlihat.
- **QA independen:** PASS. Smoke hanya mencakup satu monitor pada mesin ini; multi-monitor, DPI stress, Explorer-restart/failure injection tidak diuji. **Checkpoint:** `946a0f6`.

## 4. Ringkasan file final

- `crates/ethra-win32/src/appbar.rs` — `DockAppBar` RAII reservasi ABE_LEFT.
- `crates/ethra-win32/src/taskbar.rs` dan `lib.rs` — lease, marker kompatibel Tauri, stale recovery, watchdog, dan verifikasi restore.
- `crates/ethra-win32/src/window.rs` — hitung monitor untuk gate satu-monitor.
- `crates/ethra-app/src/main.rs` — dispatch watchdog sebelum renderer.
- `crates/ethra-app/src/dock.rs` — mutex, validasi konfigurasi, startup AppBar/taskbar dan cleanup.
- Dokumen: implementation plan #029, work doc ini, `docs/work-log.md`, `docs/code-inventory.md`, dan `docs/modules/dock/MODULE.md`.
- Perubahan di `crates/ethra-overlay/src/bridge/controls.rs` dan `crates/ethra-overlay/src/models.rs` sudah ada di worktree sebelum plan #029 dan tidak disentuh atau di-stage.
