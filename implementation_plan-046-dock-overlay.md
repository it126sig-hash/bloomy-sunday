# Perbaikan ikon Chrome, menu dock dan systray Ethra

## 1. Identitas

2026-12-22 · #046 · Dock dan ethra-overlay · BUGFIX + UI_POLISH + FEATURE · FULL

Laporan setelah persetujuan di `docs/2026-12-22-046-dock-overlay.md`.

## 2. Temuan dan reproduksi

1. Jalankan dua profil Chrome. Pada tangkapan layar, badge kanan atas berulang sedangkan avatar kanan bawah berbeda. Di `icon.rs:230–252` ikon HWND bisa sudah membawa avatar dan cache berbagi path. `dock.rs:321–325` dan `dock.slint:327` menambahkan avatar lagi. Bandingkan dengan ikon executable polos.
2. Klik kanan ikon tersembunyi dari tray Ethra. `tray.rs:379–470,903–965` membuka overflow Windows, meminta ShowContextMenu dan membersihkan overflow. Fungsi dapat mengembalikan sukses meski menu tidak terdeteksi. Uji fokus dan waktu penutupan untuk membedakan gagal membuka dari tertutup dini.
3. `dock/menu.rs:28,57,121` memakai menu native. `dock.slint:359` menampilkan Desktop statis.

## 3. Keputusan tampilan

> [!IMPORTANT]
> 1. Satu avatar kecil di kanan bawah ikon Chrome polos. Pertahankan ikon PWA terpisah. Terapkan hasil yang sama di Alt+Tab Ethra. Mixer tanpa identitas profil memakai ikon polos.
> 2. Kedua menu milik Ethra memakai latar hitam, teks putih 15 px, radius 12 px, sorotan hover dan fokus keyboard. Menu systray tetap milik aplikasi asal.
> 3. Ganti Desktop di tengah dengan nama aplikasi fokus secara vertikal. Potong nama panjang dengan elipsis, tampilkan nama lengkap saat hover dan gunakan Desktop saat desktop aktif. Prioritaskan tombol bawah saat ruang terbatas.

## 4. Dampak

Perubahan menyentuh worker ikon, overlay Alt+Tab, model fokus, popup dock dan worker tray. Hindari perubahan IPC, key pengaturan, AppBar dan lifecycle launcher. Pertahankan Win+D, drag, pin, preview dan target Close per HWND. Pisahkan perubahan lokal overlay controls.rs dan models.rs.

## 5. Berkas

- Rust di crates/ethra-win32/src/{icon,tray,dock_windows}.rs, crates/ethra-app/src/dock.rs, dock/menu.rs, dock/quick_panel.rs dan dock/quick_panel/tray.rs serta crates/ethra-overlay/src/bridge/alttab/loader.rs.
- Slint di ui/windows/dock.slint dan popup menu baru beserta registrasi build bila diperlukan.

## 6. Kontrak

Pisahkan cache dasar executable dari ikon HWND, profil dan PWA. Ambil identitas profil dari HWND sebelum komposisi di worker. Aksi popup memakai identitas stabil, validasi ulang ketika dipilih. Klik luar dan Esc menutup popup. Tray harus mempertahankan menu asli hingga dipilih atau dibatalkan dan memulihkan keadaan Windows sebelumnya pada semua jalur keluar.

## 7. Urutan pengerjaan

1. A · bloom-rust · icon.rs, dock_windows.rs dan dock.rs. Uji dua profil, pin dingin, avatar hilang dan PWA. Checkpoint fix(dock).
2. B · bloom-rust · loader.rs dan helper ikon bersama. Bandingkan hasil Alt+Tab dengan A. Checkpoint fix(overlay).
3. C · bloom-rust · tray.rs dan kedua adapter quick_panel. Cari elemen langsung sebelum fallback overflow, cegah kedipan, periksa hasil dan tampilkan kegagalan. Uji ikon terlihat dan tersembunyi, menu lambat, klik kiri, kanan dan Esc. Checkpoint fix(tray).
4. D · bloom-frontend dan bloom-rust · popup Slint, menu.rs, dock.slint dan registrasi. Uji submenu Close, aksi sistem, posisi tepi layar, DPI dan navigasi. Checkpoint feat(dock).
5. E · bloom-frontend dan bloom-rust · dock.rs dan dock.slint. Uji perpindahan fokus, nama panjang dan dock penuh. Checkpoint feat(dock).

6. F · bloom-frontend · dock.slint dan dock.rs. Umpan balik tekan singkat dan pantulan ringan saat aplikasi baru mulai berjalan. Uji drag, refresh, startup dan klik berulang. Checkpoint feat(dock).
7. G · bloom-rust · dock.rs, adapter tray dan helper aktivasi. Untuk aplikasi tersembunyi di tray, utamakan pemulihan target yang cocok sebelum launch. Uji identitas, tray hilang, aplikasi biasa dan pencegahan duplikasi. Checkpoint fix(dock).

## 8. Verifikasi

Per fase jalankan cargo check --locked, cargo clippy --locked --all-targets, cargo test --locked untuk paket terkait serta git diff --check. bloom-qa memeriksa CodeGraph, workspace, bun run build, build kedua executable dan pengujian desktop yang tersedia. Pisahkan hasil otomatis dari uji langsung. Setelah PASS, bloom-docs memperbarui laporan, inventaris, log kerja dan modul dock serta overlay.
