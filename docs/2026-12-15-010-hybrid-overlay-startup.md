# #010 (2026-12-15) — Perbaiki Startup Overlay Hybrid

- **Urutan Plan:** `#010`
- **Tanggal Mulai:** `2026-12-15`
- **Base Commit:** `32c4874`
- **Modul / Surface:** `overlay`, `Tauri startup`, `Bluetooth lifecycle`
- **Mode Tugas:** `BUGFIX` / `FULL`
- **Status Keseluruhan:** `COMPLETED` untuk bug hybrid; smoke visual/native penuh tetap `PENDING_MANUAL` pada #003.
- **Plan:** [implementation_plan-010-hybrid-overlay-startup.md](../implementation_plan-010-hybrid-overlay-startup.md)

## 1. Tujuan

Memperbaiki `bun run tauri dev` saat `ETHRA_SLINT_OVERLAY=1` memicu quit Tauri ketika menukar overlay WebView dengan sidecar Slint. Kegagalan Bluetooth adalah efek shutdown race, bukan perubahan perilaku Bluetooth yang diminta.

## 2. Pelacak Fase

| Fase | Lingkup | Status | Checkpoint | Catatan |
|---|---|---|---|---|
| A | Ubah disposal window overlay hybrid tanpa `CloseRequested` Quit | `DONE` | `bloom fix` | `.close()` diganti `.destroy()` di `src-tauri/src/main.rs`. |
| B | QA check/Clippy dan caller/lifecycle audit | `DONE` | `QA PASS` | Check, Clippy, CodeGraph audit, dan diff-check lulus. |
| C | Smoke runtime hybrid dan finalisasi docs | `DONE` | menunggu commit docs | Bloom dan sidecar hidup tanpa startup error; Ctrl+C memulihkan taskbar dan menghentikan sidecar. Visual/interaksi masih pending. |

## 3. RCA Awal

- `src-tauri/src/main.rs` menghubungkan `CloseRequested` window `overlay` ke `restore_taskbar_and_exit()`; `spawn_slint_overlay_sidecar()` memanggil `.close()` pada window yang sama hanya pada mode hybrid.
- Jalur Quit menghentikan Bluetooth service. Startup watcher berjalan asynchronous setelah itu dan dapat kalah race; `BluetoothService::start()` lalu menghasilkan pesan `Bluetooth service is stopped`.
- **Perbaikan:** gunakan `destroy()` untuk menyingkirkan WebView overlay tanpa mengirim close intent aplikasi. Implementasi Bluetooth tidak disentuh.

## 4. Log Progres & Debugging

### 2026-12-15 — Fase A — Perbaikan dan gate

- **File:** `src-tauri/src/main.rs`.
- **Perubahan:** `spawn_slint_overlay_sidecar()` mengganti `ov.close()` menjadi `ov.destroy()`. Penyingkiran window sidecar tidak lagi menjalankan `CloseRequested` aplikasi; jalur startup/shutdown Bluetooth dan cleanup taskbar tetap sama.
- **Verifikasi:** QA independen PASS — `cargo check --locked`; `cargo clippy --locked --all-targets` PASS dengan 7 warning pre-existing di `commands.rs`, `services.rs`, `updater.rs`, dan `utils.rs`; CodeGraph audit dan `git diff --check` PASS. Test suite tidak dijalankan.

### 2026-12-15 — Fase C — Hybrid smoke

- **Command:** PowerShell `$env:ETHRA_SLINT_OVERLAY = '1'; bun run tauri dev`.
- **Hasil:** Vite/Tauri berjalan; window Bloom berjudul `Bloom Dock` responsif dan `ethra-overlay.exe` aktif. Pesan `Bluetooth service is stopped` tidak muncul. Ctrl+C menghentikan dev command; sesudahnya tidak ada proses Bloom/Overlay tersisa, native taskbar visible, dan `taskbar_hidden.flag` tidak ada.
- **Batas:** `bun run tauri dev` berhenti dengan kode `130` karena dihentikan lewat Ctrl+C; ini bukan kegagalan startup. CUA tidak mendaftarkan window milik aplikasi saat smoke sehingga visual/interaksi overlay belum PASS.
- **Status:** Bug startup hybrid diperbaiki dan diverifikasi; #003 tetap `PENDING_MANUAL` untuk visual Overlay, taskbar/AppBar seluruh jalur, tray, dan smoke domain native/perangkat.

## 5. Ringkasan File Final

- `src-tauri/src/main.rs` — perbaikan disposal window overlay pada hybrid startup.
- `implementation_plan-010-hybrid-overlay-startup.md` — plan dan hasil #010.
- `docs/2026-12-15-010-hybrid-overlay-startup.md` — RCA, QA dan runtime evidence.
- `docs/work-log.md` serta `docs/modules/overlay/MODULE.md` — log/checkpoint modul.
