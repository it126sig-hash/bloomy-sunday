# Area kerja Dock 40 px dan kartu thumbnail

Tanggal 2026-12-21 · Plan #033 · Dock Ethra · BUGFIX · FULL

Catatan implementasi setelah persetujuan di `docs/2026-12-21-033-dock-workarea-preview.md`.

## Temuan

AppBar masih memperoleh batas x=48 dari Explorer ketika taskbar tersembunyi. `DockAppBar::set_left_width` menerima batas itu sebagai nilai minimum, sehingga HWND Dock berhenti di x=40 sementara jendela maximized mulai di x=48. Percobaan auto-hide sebelumnya tidak mengubah status Explorer pada desktop ini.

Gambar memperlihatkan panel sudah muncul dengan header terpotong dan kartu kosong. Panel saat ini menggabungkan animasi ukuran HWND dengan beberapa lapis clip dan opacity di Slint. Penyebab pasti belum terverifikasi dengan renderer WGPU. Reproduksi perlu membedakan kartu yang hilang dari kegagalan capture, karena judul dan ikon cadangan seharusnya tetap terlihat saat capture gagal.

## Fase

1. **A — Area kerja Windows.** Audit AppBar dan taskbar lease di `crates/ethra-win32/src/{appbar,taskbar}.rs` dan host `crates/ethra-app/src/dock.rs`. Ukur reservasi Explorer sebelum takeover. Jika masih menahan x=48 setelah negosiasi, gunakan perubahan area kerja sementara khusus monitor utama dengan pemulihan melalui lease dan watchdog. Simpan batas asli sebelum perubahan. Verifikasi area kerja dan jendela maximized pada 40, 48 dan 64 px, lalu verifikasi pemulihan setelah keluar dan penghentian paksa pada instans uji.
2. **B — Render panel.** Reproduksi dengan WGPU pada buka ulang, pindah antarikon dan pergantian jumlah kartu. Periksa `dock/preview.rs` dan `ui/windows/dock-preview.slint`. Stabilkan ukuran konten dan sederhanakan clip saat morph. Pastikan header dan kartu muncul setelah animasi, termasuk fallback saat gambar gagal diambil.
3. **C — QA dan dokumentasi.** Build, Cargo check, Clippy, diff-check dan pengujian desktop terarah. Perbarui work log, modul Dock dan inventaris jika perlu. Buat checkpoint terpisah setelah setiap fase terverifikasi.
