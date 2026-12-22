# Perbaikan klik ikon dan akses tray Windows dari dock

## 1. Identitas

2026-12-22 · #047 · Dock Slint / Win32 · BUGFIX + FEATURE + UI_POLISH · FULL

Laporan setelah persetujuan di `docs/2026-12-22-047-systray.md`.

## 2. Gejala dan diagnosis

Buka tray Ethra, tunggu ikon termuat lalu klik salah satu ikon. Kode 0x80010106 (RPC_E_CHANGED_MODE) menunjukkan konflik mode COM. Worker di quick_panel/tray.rs:150–174 dapat membaca ikon Shell sebelum inisialisasi MTA saat klik di tray.rs:294,753,942. Pemanggilan pertama yang menetapkan mode belum terkonfirmasi. Uji urutan refresh lalu klik dan bandingkan mode thread sebelum dan setelah refresh.

## 3. Keputusan

> [!IMPORTANT]
> 1. Ikon panel 22 → 16 px, huruf pengganti 17 → 14 px. Area klik tetap 48 px.
> 2. Klik kiri tombol membuka tray Ethra, klik kanan membuka panel ikon tersembunyi Windows. Klik kanan ikon aplikasi tetap membuka menu aplikasi tersebut.

## 4. Dampak

Periksa jalur refresh, aktivasi, menu, pemulihan pin dan penghentian worker. Pertahankan status taskbar, AppBar, Win+D dan pembatalan saat keluar. Tidak ada pengaturan atau IPC Tauri baru.

## 5. Berkas

- Rust di crates/ethra-win32/src/tray.rs dan crates/ethra-app/src/dock/quick_panel.rs serta dock/quick_panel/tray.rs.
- UI di ui/windows/dock.slint dan ui/windows/dock-quick-panel.slint.

## 6. Kontrak

Tetapkan mode MTA sejak awal worker dengan guard seumur thread. Seimbangkan setiap inisialisasi berhasil dan laporkan kegagalan. Pisahkan permintaan tampilan native dari mekanisme sementara untuk aksi per ikon. Pertahankan popup sampai ditutup pengguna, cegah menu latar ikut terbuka, dan pulihkan hanya keadaan Windows yang diubah Ethra. Beri pesan bila Explorer tidak menyediakan panel.

## 7. Urutan implementasi

1. A · bloom-rust · tray.rs dan worker. Uji refresh berulang, klik kiri dan kanan, pemulihan pin serta shutdown. Checkpoint fix(tray).
2. B · bloom-frontend · TrayTile. Periksa skala 100–150%, glyph dan area klik. Checkpoint style(dock).
3. C · bloom-rust · tray.rs dan adapter. Uji tampil native, Esc, klik luar, buka ulang dan keluar saat popup terbuka. Checkpoint feat(tray).
4. D · bloom-frontend · tombol dock dan quick_panel.rs. Uji pemisahan klik tombol, ikon dan latar dock. Checkpoint feat(dock).

## 8. Verifikasi

Setiap fase menjalankan cargo check --locked, cargo clippy --locked --all-targets, cargo test --locked untuk paket terkait dan git diff --check. bloom-qa mengaudit pemanggil, build, tes workspace dan interaksi desktop yang tersedia. Sesudah PASS, bloom-docs memperbarui laporan, modul dock, work log dan inventaris.
