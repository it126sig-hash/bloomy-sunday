# #035 — Panel sistem Dock Slint

- Tanggal `2026-12-21`
- Mode FEATURE / FULL
- Host `ethra-app --dock`
- Log [#035](docs/2026-12-21-035-dock-quick-panels.md)

## Tujuan

Aktifkan tombol Wi-Fi, Bluetooth, baterai dan Control Center di rail. Tampilkan tanggal lokal di bawah jam dan buka kalender bulanan Bloom dari tombol jam. Lonceng membuka Notification Center Windows. Gunakan screenshot untuk susunan rail dan panel, warna mengikuti tema Bloom.

## Keputusan implementasi

- Panel terpisah dari preview aplikasi, terbuka di kanan rail dekat bagian bawah dan berada dalam batas monitor. Tab aktif mengikuti ikon yang diklik. Klik ikon aktif, tombol tutup, atau luar panel menutupnya.
- Wi-Fi menampilkan jaringan nyata, toggle, scan, koneksi profil tersimpan dan pelepasan sambungan. Setup jaringan baru diteruskan ke Windows. Bluetooth menampilkan perangkat berpasangan dan status aktual, dengan toggle, koneksi untuk perangkat yang mendukungnya serta akses pairing di Windows.
- Baterai menampilkan pengisian, persentase dan power plans Windows. Control Center menyediakan Wi-Fi/Bluetooth, Focus dan Settings Windows, volume, brightness serta pintasan sistem. Kalender menyorot hari ini dan menyediakan navigasi bulan. System Tray overflow memiliki fase tersendiri di roadmap.
- Dock memakai panggilan Rust langsung dan callback Slint. Preview, AppBar, watchdog, dan format pengaturan tetap memakai kontrak yang ada.

## Fase implementasi

1. **Fase A** — Panel, tab, rail dan kalender visual di `ui/windows/{app,dock,dock-quick-panel}.slint`. Verifikasi kompilasi Slint.
2. **Fase B** — Worker snapshot dan operasi Windows di `crates/ethra-win32/src/dock_quick_system.rs`, power plans di `crates/ethra-win32/src/power_plans.rs`. Verifikasi Rust check, Clippy, dan unit tests terkait.
3. **Fase C** — Controller popup, tanggal, navigasi kalender, integrasi lonceng dan koordinasi preview di `crates/ethra-app/src/{dock.rs,dock/quick_panel.rs,dock/preview.rs,notch.rs}`. Verifikasi check, Clippy, tests dan diff-check.
4. **Fase D** — QA independen, smoke Windows, checkpoint dan sinkronisasi log, modul, serta inventaris.
