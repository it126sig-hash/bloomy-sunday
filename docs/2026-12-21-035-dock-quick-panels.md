# #035 (2026-12-21) — Panel sistem Dock Slint

- Base commit `dda01dd`
- Status `COMPLETED` — QA independen lulus. Interaksi langsung di Windows masih perlu diverifikasi.
- Rencana [Panel sistem Dock Slint](../implementation_plan-035-dock-quick-panels.md)

## Fase

1. A — UI Slint, `DONE` (`abbf8d1`).
2. B — Layanan Windows, `DONE` (`1970f78`).
3. C — Integrasi host Dock, `DONE` (`298b2be`).
4. D — QA, smoke, dan dokumentasi, `DONE`.

## Fase A — UI Slint

Rail memiliki tombol sistem, jam dengan tempat tanggal, dan lonceng. Quick panel mendefinisikan tab, status perangkat, kontrol, dan grid kalender. Koneksi callback dan data Windows menyusul di fase berikutnya.

Checkpoint `abbf8d1`. `cargo check --locked -p ethra-app` dan diff-check fase lulus.

## Fase B — Layanan Windows

Worker latar menyampel status dan menjalankan aksi dari panel. Tab terakhir tetap tersampaikan ketika antrean aksi penuh. Power plans menggunakan API Windows untuk mengambil nama lokal dan skema aktif. Cargo check, Clippy dan 82 tes `ethra-win32` lulus. Clippy memuat satu peringatan lama di `audio.rs`.

Checkpoint `1970f78`. Uji baca-saja pada Windows menerima hasil Wi-Fi dan Bluetooth, mendeteksi baterai serta satu power plan aktif, dan membaca volume serta brightness.

## Fase C — Integrasi Dock

Tombol rail membuka panel di samping Dock dan menutup preview jendela. Jam menampilkan tanggal lokal format `DD/MM` dan membuka kalender bulanan. Lonceng membuka Notification Center Windows. Penempatan panel memakai skala DPI dan batas monitor. Dock memulihkan AppBar dan taskbar sebelum menunggu worker berhenti.

Checkpoint `298b2be`. Kalender menyorot hari ini dan mendukung perpindahan bulan. Penyiapan Wi-Fi baru dan pairing Bluetooth diteruskan ke Windows Settings. System Tray overflow tetap menjadi pekerjaan tersendiri. Tidak ada perubahan IPC atau pengaturan Bloom.

## Fase D — QA dan smoke Windows

- QA independen lulus untuk Cargo check, Clippy, 55 tes `ethra-app`, 82 tes `ethra-win32`, dan `git diff --check dda01dd..298b2be`. Clippy hanya melaporkan peringatan lama di `audio.rs:143` dan `weather.rs:169`. `bun run build` dan `cargo build --locked -p ethra-app` lulus.
- Build terbaru berjalan dengan fixture `APPDATA` sementara. HWND Dock responsif pada mode `peek` dan taskbar native tetap tersedia. Uji worker baca-saja memverifikasi Wi-Fi, Bluetooth, baterai, satu power plan aktif, volume, serta brightness. Otomasi tidak menemukan jendela Dock yang tidak mengambil fokus. Klik fisik, pembukaan Notification Center, serta aksi yang mengubah pengaturan perangkat belum terverifikasi.

## Ringkasan berkas

- UI Slint berada di `ui/windows/{app,dock,dock-quick-panel}.slint`.
- Integrasi host berada di `crates/ethra-app/src/{dock.rs,dock/preview.rs,dock/quick_panel.rs,notch.rs}`.
- Layanan Windows berada di `crates/ethra-win32/src/{lib,dock_quick_system,power_plans}.rs`.
- Rencana `implementation_plan-035-dock-quick-panels.md`. Catatan akhir berada di work doc ini, `docs/work-log.md`, `docs/code-inventory.md`, dan `docs/modules/dock/MODULE.md`.
