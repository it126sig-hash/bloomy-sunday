# #035 (2026-12-21) — Panel sistem Dock Slint

- Base commit `dda01dd`
- Status `IN_PROGRESS`
- Rencana [Panel sistem Dock Slint](../implementation_plan-035-dock-quick-panels.md)

## Fase

1. A — UI Slint.
2. B — Layanan Windows.
3. C — Integrasi host Dock.
4. D — QA, smoke, dan dokumentasi.

## Fase A — UI Slint

Rail memiliki tombol sistem, jam dengan tempat tanggal, dan lonceng. Quick panel mendefinisikan tab, status perangkat, kontrol, dan grid kalender. Koneksi callback dan data Windows menyusul di fase berikutnya.

Checkpoint `abbf8d1`. `cargo check --locked -p ethra-app` dan diff-check fase lulus.

## Fase B — Layanan Windows

Worker latar menyampel status dan menjalankan aksi dari panel. Tab terakhir tetap tersampaikan ketika antrean aksi penuh. Power plans menggunakan API Windows untuk mengambil nama lokal dan skema aktif. Cargo check, Clippy dan 82 tes `ethra-win32` lulus. Clippy memuat satu peringatan lama di `audio.rs`.

Checkpoint `1970f78`. Uji baca-saja pada Windows menerima hasil Wi-Fi dan Bluetooth, mendeteksi baterai serta satu power plan aktif, dan membaca volume serta brightness.

## Fase C — Integrasi Dock

Tombol rail membuka panel di samping Dock dan menutup preview jendela. Jam menampilkan tanggal lokal format `DD/MM` dan membuka kalender bulanan. Lonceng membuka Notification Center Windows. Penempatan panel memakai skala DPI dan batas monitor. Dock memulihkan AppBar dan taskbar sebelum menunggu worker berhenti.
