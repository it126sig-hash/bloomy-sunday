# #040 — Nama Ethra, Task View, dan notifikasi Notch

- Tanggal: 2026-12-21
- Mode: BUGFIX / FULL
- Modul: installer, Dock, Notch dan Windows notifications
- Work doc: `docs/2026-12-21-040-ethra-task-view-notifications.md`

## 1. Nama aplikasi

Ubah nama yang terlihat di installer, Start Menu, Installed Apps, tray, Settings, dan judul jendela Slint menjadi Ethra. Uji pemasangan di atas pilot Bloom Slint untuk memastikan entri lama diganti. Pertahankan kunci uninstall dan gunakan lokasi instalasi sebelumnya jika terdaftar. Pengaturan bersama tetap dapat dibaca oleh Ethra.

File awal: `installer/bloom-slint.nsi`, `scripts/build-slint-installer.ps1`, workflow installer, string UI Slint dan menu tray.

## 2. Keluarkan Dock dan Notch dari Task View

Audit gaya Win32 setelah jendela ditampilkan, setelah pengaturan ulang Slint dan setelah Notch dibuka atau ditutup. Terapkan atribut tool window dan hapus gaya yang memaksa jendela tampil sebagai aplikasi di shell. Pertahankan aktivasi yang dibutuhkan Notch untuk menerima input dan jalur cleanup AppBar.

File awal: `crates/ethra-win32/src/window.rs`, `crates/ethra-app/src/dock.rs`, `crates/ethra-app/src/notch.rs`. Gate: uji Win+Tab di Windows dengan kedua jendela aktif, Settings tetap muncul, dan Dock/Notch merespons input.

## 3. Kembalikan akses notifikasi baru

Installer NSIS saat ini tidak mendaftarkan package identity. Notch menggunakan `UserNotificationListener`, dan manifest MSIX lama sudah mendeklarasikan `userNotificationListener`. Konfirmasi status WinRT pada instalasi NSIS serta status izin profil uji. Siapkan paket identitas dengan lokasi eksternal yang mendaftarkan capability dan memberi identitas pada executable launcher dan worker Notch. Pertahankan NSIS dan satu shortcut Ethra. Gunakan sertifikat rilis yang dipercaya untuk paket distribusi. Jangan mengubah certificate store pengguna selama uji biasa.

Periksa juga perilaku listener saat registrasi event gagal. Pemanggilan untuk mengambil daftar harus tetap dapat dipakai sebagai jalur cadangan jika Windows mengizinkan pembacaan. Laporkan jika Windows belum memberi izin agar panel tidak terlihat sama dengan kotak masuk kosong.

File awal: manifest identitas Ethra, skrip packaging NSIS, `crates/ethra-win32/src/notifications.rs`, `crates/ethra-app/src/notch.rs`.

## 4. Gerbang verifikasi dan checkpoint

1. Bangun workspace Rust, jalankan check, Clippy dan unit test sesuai repo.
2. Bangun dan uji installer baru, pasang di atas pilot, periksa nama dan shortcut, lalu uninstall.
3. Jalankan smoke Task View dan AppBar. Pastikan native taskbar pulih ketika Ethra ditutup.
4. Uji akses dan toast dari aplikasi lain pada paket beridentitas. Konfirmasi toast baru dan badge Notch, termasuk setelah restart. Catat kesiapan signing jika sertifikat distribusi belum tersedia.
5. Catat checkpoint setiap fase dan sinkronkan inventaris, work log, serta modul Notch dan Dock.
