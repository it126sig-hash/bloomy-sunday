# Plan #010 — Perbaiki Startup Overlay Hybrid

## Identitas Plan

- **Tanggal Plan:** `2026-12-15`
- **Urutan Plan:** `#010`
- **Tier:** `FULL`
- **Modul/Surface:** `overlay`, `Tauri startup`, `Bluetooth lifecycle`
- **Mode:** `BUGFIX`
- **Base Commit:** `32c4874`
- **Work doc:** `docs/2026-12-15-010-hybrid-overlay-startup.md`
- **Status:** `COMPLETED` — hybrid smoke sukses; prasyarat visual/native #003 tetap terpisah.

## Akar Masalah

Dalam mode `ETHRA_SLINT_OVERLAY=1`, `spawn_slint_overlay_sidecar()` memanggil `ov.close()` pada window Tauri `overlay`. Setup sebelumnya memasang `CloseRequested` handler pada window itu yang menganggap close sebagai Quit dan memanggil `restore_taskbar_and_exit()`. Cleanup menghentikan Bluetooth service sebelum worker `initialize_bluetooth_service()` selesai memulai watcher; `BluetoothService::start()` kemudian melihat state `stopping` dan mencetak `Bluetooth service is stopped`. Mode Tauri normal tidak menutup window tersebut.

## Langkah Berurutan

1. **Fase A — Fix lifecycle window hybrid (1 file):** ganti close yang memicu handler Quit dengan penghancuran window overlay langsung (`destroy()`), mengikuti jalur shutdown yang sudah memakai `destroy()`; pertahankan semua cleanup Bluetooth/taskbar dan jangan mengubah urutan startup domain lain.
2. **Fase B — Gate Rust:** jalankan `cargo check --locked` dan `cargo clippy --locked --all-targets` di `src-tauri`; audit `CloseRequested` dan caller shutdown dengan CodeGraph serta `git diff --check`.
3. **Fase C — Runtime hybrid:** jalankan PowerShell `$env:ETHRA_SLINT_OVERLAY = '1'; bun run tauri dev`; konfirmasi proses Bloom dan sidecar hidup tanpa pesan service-stopped, lalu Ctrl+C memastikan sidecar berhenti dan taskbar dipulihkan.
4. Sinkronkan `docs/work-log.md`, work doc #010, dan `docs/modules/overlay/MODULE.md` setelah gate QA; pertahankan prasyarat manual #003 sampai seluruh smoke Windows selesai.

## Batas Perubahan

- File produksi Fase A: `src-tauri/src/main.rs` saja.
- Tidak mengubah implementasi Bluetooth, setting, IPC, event, atau konfigurasi taskbar/AppBar.
- Bila runtime hybrid masih gagal setelah fix, tangkap error lengkap dan jangan menganggap pesan async Bluetooth sebagai akar error baru tanpa bukti.

## Hasil

- **Fase A:** `.close()` diganti `.destroy()` pada window Tauri `overlay`; CloseRequested tidak lagi dipicu saat pergantian ke sidecar.
- **Fase B:** `cargo check --locked`, `cargo clippy --locked --all-targets`, CodeGraph lifecycle audit, dan `git diff --check` PASS. Clippy melaporkan 7 warning lama di file lain.
- **Fase C:** hybrid runtime menampilkan `Bloom Dock`; proses `ethra-overlay.exe` hidup; pesan Bluetooth service stopped tidak muncul. Setelah Ctrl+C, kedua proses berhenti, native taskbar terlihat, marker taskbar tidak ada, dan env hanya berlaku pada proses shell uji.
- Test suite tidak dijalankan. Pemeriksaan visual/interaksi Overlay dan smoke native penuh tetap menunggu sesuai #003.

## Exit Criteria

- Tidak ada Quit/shutdown ketika window Tauri `overlay` diganti oleh sidecar Slint.
- Rust gates lulus dan runtime hybrid tetap hidup dengan sidecar aktif.
- Jalur keluar tetap membersihkan sidecar, AppBar, serta memulihkan taskbar.
