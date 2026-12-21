# Perbaikan notch dan pratinjau notifikasi Windows

Tanggal plan 2026-12-21 · Urutan plan #042 · Modul notch · BUGFIX + FEATURE + UI_POLISH · FULL

Work doc setelah persetujuan — `docs/2026-12-21-042-notch.md`

## 1. Masalah dan cara reproduksi

- Buka Notifications dengan tujuh pesan panjang. Di [notification_panel.slint](ui/panels/notification_panel.slint#L253), tinggi minimum 52 px belum menampung padding, metadata, judul dan dua baris isi. Kartu tidak memotong teks yang keluar dari batasnya.
- Buka jendela biasa, maksimalkan lalu pindah fokus. [notch.slint](ui/windows/notch.slint#L12) meminta always-on-top, tetapi [notch.rs](crates/ethra-app/src/notch.rs#L1568) mempertahankan urutan jendela saat reposisi. Periksa status topmost HWND saat muncul dan setelah sembunyi untuk membedakan kehilangan urutan dari auto-hide.
- Seret slider dan bandingkan dengan pengaturan Windows. [notch.rs](crates/ethra-app/src/notch.rs#L2301) hanya membaca ulang mute setelah mengatur volume dan tidak memeriksa hasil brightness. [audio.rs](crates/ethra-win32/src/audio.rs#L269) mengabaikan kegagalan setter. [brightness.rs](crates/ethra-win32/src/brightness.rs#L28) hanya mencoba WMI pada jalur langsung. Verifikasi input, antrean dan hasil Windows sebelum menyimpulkan penyebab pada perangkat pengguna.

- [Antrean kontrol](crates/ethra-app/src/notch.rs#L2024) mengabaikan kegagalan pengiriman bila 32 slot penuh. Pertahankan nilai drag terakhir walau worker sibuk. Gunakan [re_assert_topmost](crates/ethra-win32/src/window.rs#L86) saat diperlukan. Pantau daya dan perangkat juga ketika panel tertutup.

## 2. Perilaku yang diusulkan

> [!IMPORTANT]
> 1. Pertahankan posisi layar dan mode visibilitas pengguna. Saat terlihat, notch berada di depan jendela biasa tanpa merebut fokus.
> 2. Saat tertutup, notch sedikit melebar dan meninggi selama sekitar 3 detik untuk menampilkan sumber, judul dan ringkasan. Pesan baru menggantikan pratinjau sebelumnya dan mengulang durasi. Panel yang sedang dipakai tetap terbuka.
> 3. Tampilkan perubahan daya AC, perangkat USB dan Bluetooth tersambung/terputus, baterai turun ke ≤10% saat tidak mengisi dan penuh 100%. Satu kali per transisi. Abaikan data awal, status tidak diketahui dan duplikat.

## 3. Cakupan dan kontrak

CodeGraph menghubungkan WindowsNotificationService ke host Slint dan Tauri, serta set_brightness ke notch, overlay dan dock. Pertahankan kompatibilitas pemanggil lain. Perubahan lokal overlay dan rencana dock tetap terpisah.

- Rust — [host](crates/ethra-app/src/notch.rs), modul status pratinjau dan pemantau perangkat, [metrik daya](crates/ethra-win32/src/system_metrics.rs), audio dan brightness. Kirim perubahan dari worker ke event loop Slint, hentikan pemantau bersama window.
- Slint — [shell](ui/windows/notch.slint), [daftar](ui/panels/notification_panel.slint) dan [kontrol](ui/panels/control_panel.slint). Gunakan timer morph dan geometri hit-test yang sama. Simpan riwayat Windows dan aksi hapus terpisah dari status sistem sementara.
- Tidak ada rencana mengubah IPC Tauri, React, CSP, key bloom-*, registrasi AppBar atau pemulihan taskbar.

## 4. Urutan kerja dan checkpoint

Setiap langkah implementasi diverifikasi terpisah dan diikuti commit terbatas pada berkas fase dan log.

| Langkah | Agen dan berkas | Kriteria lulus | Checkpoint |
| --- | --- | --- | --- |
| 1. A | frontend · notification_panel.slint | Kartu pendek/panjang tidak bertumpuk, scroll dan tombol tetap dapat digunakan | fix(notch): [A] rapikan kartu |
| 2. B | rust · notch.rs | Topmost bertahan setelah show, resize dan pindah fokus tanpa merusak smart/peek | fix(notch): [B] pertahankan topmost |
| 3. C | rust · notch.rs, notch_preview.rs | Uji snapshot awal, pesan serentak, hapus, kedaluwarsa dan pesan pengganti | feat(notch): [C] pilih pesan terbaru |
| 4. D | rust + frontend · notch.rs, notch.slint | Morph masuk dan kembali mulus, hover dan panel aktif tetap berfungsi | feat(notch): [D] tampilkan pratinjau |
| 5. E | rust · system_metrics.rs, notch_preview.rs, notch.rs | Uji daya, ambang baterai, pengisian ulang dan PC tanpa baterai | feat(notch): [E] tampilkan status daya |
| 6. F | rust · modul perangkat Win32, lib.rs, notch.rs, Cargo.toml bila perlu | Perubahan koneksi aktual terdeteksi sekali, watcher berhenti saat keluar | feat(notch): [F] laporkan koneksi perangkat |
| 7. G | rust · audio.rs, brightness.rs | Hasil baca/tulis dapat diperiksa, gunakan dukungan monitor fisik yang ada bila sesuai | fix(notch): [G] verifikasi kontrol Windows |
| 8. H | rust + frontend · notch.rs, control_panel.slint, notch.slint | Klik, drag dan scroll sesuai nilai aktual, tampilkan jika tidak didukung | fix(notch): [H] sinkronkan slider |
| 9. QA | bloom-qa | Audit independen dan tes di bawah | fix(notch): [3B] bila diperlukan |
| 10. Docs | bloom-docs | Work log, inventaris, modul notch dan work doc sinkron | docs(notch): [4] catat hasil |

## 5. Verifikasi

Jalankan cargo check --locked, cargo clippy --locked --all-targets dan cargo test --locked pada crate terdampak, git diff --check per fase, audit pemanggil CodeGraph dan bun run build untuk regresi frontend bila tersedia. Uji host Slint di Windows dengan tujuh pesan panjang, notifikasi beruntun, pergantian aplikasi, daya dan perangkat fisik, serta bandingkan kedua slider dengan Windows. Pisahkan hasil otomatis, simulasi dan pengujian perangkat yang belum tersedia. Periksa cleanup saat keluar.
