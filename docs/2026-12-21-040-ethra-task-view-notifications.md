# #040 (2026-12-21) — Nama Ethra, Task View, dan notifikasi Notch

- Mode: BUGFIX / FULL
- Rencana: [#040](../implementation_plan-040-ethra-task-view-notifications.md)
- Checkpoint implementasi: `29195ab`
- Status: installer dibangun dan upgrade lokal lulus. Daftar kartu Win+Tab belum dapat diamati melalui alat UI.

## 1. Nama, installer, dan autostart

Installer mengganti shortcut dan nama di Installed Apps menjadi Ethra. Upgrade pilot memakai lokasi instalasi yang terdaftar dan menghapus shortcut Bloom lama. Settings menggunakan nilai startup Ethra yang membuka launcher Slint. Installer meminta launcher ditutup sebelum upgrade atau uninstall.

## 2. Task View

Dock dan Notch menetapkan `WS_EX_TOOLWINDOW` dan menghapus `WS_EX_APPWINDOW` tanpa mengubah izin aktivasi saat style diperiksa ulang. Pemeriksaan HWND sesaat setelah proses muncul menangkap gaya awal Winit sebelum koreksi. Setelah startup, kedua jendela menunjukkan `0x08000198` pada lima sampel beruntun. Pengamatan Win+Tab melalui alat UI tidak membuka daftar kartu untuk diperiksa.

## 3. Notifikasi

Installer menambahkan paket identitas eksternal `Ethra.Desktop` dengan capability `userNotificationListener`. Probe pada paket terdaftar menerima satu toast sintetis melalui callback dan snapshot, lalu menghapus toast uji. Upgrade pada instalasi aktual memberi proses Notch identitas `Ethra.Desktop`. Polling tetap berjalan bila registrasi callback gagal. Tombol Allow meminta izin dengan Notch di foreground.

## 4. QA dan distribusi

- `cargo check --workspace --locked`, Clippy, 212 unit test, build release dan NSIS lulus. Clippy menyisakan dua warning lama. Registrasi dan penghapusan identitas lulus pada folder uji.
- Installer lokal `artifacts/Ethra_0.1.0_x64-setup.exe` mencakup paket identitas yang ditandatangani sertifikat pengembangan yang sudah dipercaya mesin ini. Workflow GitHub memerlukan rahasia signing agar artefaknya menyertakan identitas notifikasi.
- Build lokal memakai checkout aktif, termasuk perubahan Overlay pengguna di luar checkpoint ini.
