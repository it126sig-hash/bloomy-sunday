# Menu dock, identitas Chrome dan panel sistem Ethra

## 1. Identitas

Tanggal 2026-12-21 · Urutan #043 · Dock Slint · FEATURE + BUGFIX + UI_POLISH · FULL

Nomor #042 sudah digunakan oleh rencana notch. Setelah persetujuan, catat base commit di `docs/2026-12-21-043-dock.md`.

## 2. Temuan dan tujuan

1. Dock vertikal sudah memiliki titik 3 px dan area gulir tersembunyi dengan batas 52% di `dock.slint:148–205`. Bedakan aplikasi yang sedang berjalan dari jendela yang sedang difokuskan. Jaga agar semua ikon tetap terjangkau.
2. Di `dock-quick-panel.slint:300,473` tinggi panel jaringan tetap. Klik baris langsung menjalankan aksi di `quick_panel.rs:785–800`. Pengguna perlu melihat pilihan dulu.
3. Untuk reproduksi, buka Control Center, geser kedua slider, lepaskan lalu bandingkan dengan nilai sistem. Slider hanya mengirim saat dilepas di `dock-quick-panel.slint:226–234`. Callback di `quick_panel.rs:250–259` sudah terhubung. Setter di `dock_quick_system.rs:247–248` tidak melaporkan keberhasilan. Periksa input, pembaruan berkala dan hasil Windows sebelum menyimpulkan penyebab.

4. Di `dock_windows.rs:133–174`, Ethra sudah membaca ID profil Chrome dan membedakan aplikasi web terpasang (PWA) lewat AppUserModelID Windows (AUMID). Nama dan ikon profil masih kosong. Periksa juga pencocokan pin di `dock_model.rs:18` agar dua profil tidak bertukar ikon atau target klik.
5. Launcher memiliki jalur `request_settings` dan aksi tray `quit` di `launcher.rs:44,131–146`. Menu dock perlu mengakses keduanya dari proses dock, termasuk saat berjalan mandiri.

## 3. Keputusan untuk ditinjau

> [!IMPORTANT]
> 1. Titik menandai aplikasi berjalan, garis aksen menandai fokus. Pin yang belum berjalan tidak punya tanda.
> 2. Menu klik kanan berisi Run app again, Close dan Pin to dock atau Unpin from dock. Jika jendela lebih dari satu, pilih target Close. Aplikasi satu instans mungkin membuka kembali jendela yang sama.
> 3. Minta konfirmasi sebelum Forget menghapus profil atau pasangan. Gunakan dialog Windows untuk kredensial baru, pairing dan perangkat yang tidak mendukung koneksi langsung.
> 4. Kalender lokal Indonesia menandai tanggal dan menampilkan nama libur nasional serta cuti bersama secara terpisah. Gunakan sumber Kementerian PANRB [2026](https://www.menpan.go.id/posts/penetapan-libur-nasional-dan-cuti-bersama-2026-menteri-panrb-permudah-perencanaan-kegiatan-dan-layanan-masyarakat) dan [2027](https://www.menpan.go.id/posts/pemerintah-tetapkan-18-hari-libur-nasional-dan-8-hari-cuti-bersama-tahun-2027). Bedakan tahun tanpa data dari bulan tanpa libur.

> 5. Klik kanan area kosong atau pemisah dock membuka **Task Manager**, **Settings** (pengaturan Ethra) dan **Quit Ethra**. Klik kanan ikon tetap membuka menu aplikasi. Pastikan ada area untuk membuka menu dock saat daftar penuh.
> 6. Tampilkan satu ikon Chrome per profil dengan avatar kecil di sudut, terpisah dari indikator aktif. Jika avatar lokal tidak tersedia, gunakan inisial atau penanda pembeda yang stabil. Gabungkan jendela dari profil yang sama.
> 7. Setiap aplikasi web Chrome terpasang memakai ikon dan grup sendiri, terpisah dari Chrome dan aplikasi web lain. Tab situs biasa tetap berada di grup profil Chrome.

## 4. Dampak

DockWindow memakai model aplikasi dan preview per HWND. QuickPanel mengirim QuickCommand ke worker Windows lalu menerima QuickSnapshot. CodeGraph menunjukkan kontrol layar juga dipakai notch dan overlay. Pertahankan kompatibilitas pemanggil, format pinned_apps.json, lebar AppBar, pemulihan taskbar dan perilaku hover. Pisahkan perubahan lokal notch dan overlay.

## 5. Berkas utama

- UI Slint di [dock](ui/windows/dock.slint) dan [panel](ui/windows/dock-quick-panel.slint).
- Rust aplikasi di [dock.rs](crates/ethra-app/src/dock.rs), [model](crates/ethra-app/src/dock_model.rs), [preview](crates/ethra-app/src/dock/preview.rs) dan [quick_panel.rs](crates/ethra-app/src/dock/quick_panel.rs).
- Backend di [worker](crates/ethra-win32/src/dock_quick_system.rs), [Wi-Fi](crates/ethra-win32/src/wifi.rs), [Bluetooth](crates/ethra-win32/src/bluetooth.rs), [audio](crates/ethra-win32/src/audio.rs) dan [layar](crates/ethra-win32/src/brightness.rs).

- Identitas aplikasi dan siklus hidup berada di [dock_windows.rs](crates/ethra-win32/src/dock_windows.rs), [model inti](crates/ethra-core/src/dock.rs) dan [launcher.rs](crates/ethra-app/src/launcher.rs).

## 6. Kontrak

Gunakan identitas aplikasi stabil dan HWND yang masih valid untuk aksi jendela. Luncurkan ulang tanpa melalui fokus biasa. Kirim permintaan tutup normal agar dialog penyimpanan tetap bekerja. Gunakan perintah koneksi eksplisit dengan SSID atau ID perangkat dan validasi ulang status. Tampilkan kegagalan, termasuk saat kontrol layar tidak didukung. Tidak perlu IPC Tauri, event publik, pengaturan bloom-* atau izin jaringan baru.

### Identitas ikon dan aksi dock

1. Gunakan identitas browser dan ID profil untuk Chrome. Untuk PWA utamakan AUMID atau ID aplikasi dan pertahankan profil peluncuran bila tersedia. Gunakan identitas yang sama untuk pengelompokan, cache ikon, preview, pin, fokus, buka ulang dan Close. Jangan menebak profil dari judul tab. Pertahankan kompatibilitas pin lama.
2. Ambil avatar lokal dan ikon PWA dari sumber lokal yang sesuai, termasuk shortcut aplikasi atau ikon jendela. Hindari pemuatan berulang saat daftar diperbarui. Jika ikon PWA gagal dibaca, tampilkan penanda aplikasi tersendiri dan pertahankan grupnya. Uji ikon pin ketika aplikasi tertutup dan setelah restart.
3. Buka Task Manager Windows dan arahkan Settings ke pengaturan Ethra yang sudah berjalan atau buka bila belum tersedia. Teruskan Quit Ethra ke launcher lewat sinyal antarproses yang ditangani seperti Quit dari tray. Pastikan semua proses Ethra berhenti secara tertib, AppBar dilepas dan taskbar kembali. Untuk dock mandiri gunakan jalur keluar lokal yang menjalankan cleanup. Tampilkan kegagalan jika aksi tidak dapat dijalankan.

## 7. Urutan implementasi

Setiap langkah diverifikasi dan di-commit terpisah oleh orkestrator setelah memeriksa status dan diff. Gunakan bloom-rust untuk Rust dan bloom-frontend untuk Slint. Pisahkan perubahan model dan tampilan bila perlu.

| No | Fase dan cakupan | Syarat lulus | Checkpoint |
|---|---|---|---|
| 0 | A0 · HWND notch dan dock | Saat Win+D ditekan berulang, kedua shell tetap terlihat tanpa mengambil fokus atau mengganggu Show Desktop dan auto-hide | fix(shell) [A0] |
| 1 | A · dock_model, dock.rs, dock.slint, preview | Fokus dan running berbeda, batas mengikuti ruang layar, wheel tanpa scrollbar, preview sejajar setelah gulir | feat(dock) [A] |
| 2.1 | B1 · dock_windows.rs, model inti, dock_model.rs | Dua profil Chrome terpisah, dua jendela profil sama tergabung, dua PWA berbeda tetap mandiri. Uji pin lama dan identitas yang tidak lengkap | feat(dock) [B1] |
| 2.2 | B2 · pemuat ikon, dock.rs, dock.slint | Avatar profil dan ikon PWA benar saat berjalan maupun dipin. Uji avatar hilang, perubahan skala layar dan indikator fokus | feat(dock) [B2] |
| 2.3 | B3 · dock.rs, dock.slint, menu aplikasi | Uji buka ulang pada profil atau PWA yang benar, tutup satu jendela, pin persisten, klik luar dan interaksi hover | feat(dock) [B3] |
| 2.4 | B4 · launcher.rs, dock.rs, dock.slint, menu dock | Klik kanan latar dan pemisah membuka tiga aksi sistem. Uji Settings tanpa duplikasi, Task Manager, Quit Ethra dari launcher dan mode mandiri, pemulihan taskbar dan ruang kerja | feat(dock) [B4] |
| 3 | C · worker, Wi-Fi dan Bluetooth | Uji connect, disconnect, forget, status berubah dan kegagalan tanpa mengubah perangkat lain | feat(dock) [C] |
| 4 | D · quick_panel.rs dan panel Slint | Uji 0, 1, banyak baris dan ekspansi satu pilihan. Batasi tinggi sesuai monitor, gulir hanya daftar, perbarui posisi saat ukuran berubah | feat(dock) [D] |
| 5 | E1 · worker, audio, brightness | Telusuri setter dan baca balik nilai, uji rentang 0–100 serta kegagalan | fix(dock) [E1] |
| 6 | E2 · quick_panel.rs dan panel Slint | Uji klik, drag dan keyboard. Cegah snapshot lama menimpa interaksi dan batasi frekuensi panggilan | fix(dock) [E2] |
| 7 | F · panel baterai | Utamakan persentase dan status pengisian, sejajarkan detail, sembunyikan estimasi kosong, uji tanpa baterai | style(dock) [F] |
| 8 | G · modul libur lokal, quick_panel.rs dan panel Slint | Cocokkan data dengan sumber, uji pergantian bulan dan tahun, tanggal hari ini serta nama panjang | feat(dock) [G] |

### Lanjutan setelah langkah 8 sesuai permintaan pengguna

9. H · Hilangkan tombol pin langsung setelah fitur sebelumnya selesai. Pin/Unpin tetap di menu ikon. Tambahkan seret ikon untuk mengatur urutan, simpan urutan pin dan pertahankan urutan aplikasi berjalan selama sesi tanpa menyematkannya otomatis. Uji klik, seret, scroll, menu dan pemuatan ulang pin. Checkpoint feat(dock) [H].

## 8. QA dan dokumentasi

1. Jalankan cargo check --locked, cargo clippy --locked --all-targets dan cargo test --locked untuk paket workspace terdampak serta git diff --check per fase.
2. bloom-qa mengaudit pemanggil dengan CodeGraph, memeriksa build frontend dan gate Rust sesuai target. Uji visual melalui ethra-app --dock di lingkungan aman. Pisahkan hasil uji otomatis dari pengujian perangkat fisik. Hindari memutus jaringan yang dipakai dan menghapus profil nyata.
3. Setelah PASS, bloom-docs menyelaraskan work log, modul dock, inventaris dan laporan kerja. Perbarui SETTINGS.md bila kontrak berubah. Commit dokumentasi terpisah.
