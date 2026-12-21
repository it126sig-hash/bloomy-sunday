---
UserFacing: true
RequestFeedback: true
Summary: Dock Ethra menempel di tepi kiri, lebar dinamis, dan panel thumbnail menyatu dengan Dock.
---

# Dock Ethra di tepi kiri dengan panel thumbnail menyatu

## 1. Identitas

Tanggal plan `2026-12-21` · Urutan `#032` · Modul `dock` · BUGFIX + FEATURE + UI_POLISH · FULL

Log setelah persetujuan di `docs/2026-12-21-032-dock-edge-morph.md`.

## 2. Gejala dan penyebab

Saat menjalankan `ethra-app --dock` dengan fixed, left dan primary, posisi yang terukur adalah x=48 dengan lebar 64 px. Log startup juga mencatat offset 48. Di `crates/ethra-win32/src/appbar.rs:35`, Windows mengembalikan batas kiri yang sudah bergeser. `crates/ethra-app/src/dock.rs:484` menyimpan hasil itu sebelum takeover di baris 505. Fungsi di baris 62 memakai kembali koordinat tadi untuk setiap percobaan. Pemilik reservasi awal perlu dipastikan dari perubahan area kerja saat takeover.

Saat audit #032, Bloom terpasang aktif bersama watchdog dan Ethra tidak aktif. Ini belum membuktikan siapa pemilik reservasi saat peluncuran sebelumnya. Untuk verifikasi, tutup Bloom secara normal, tunggu pelepasan reservasi dan pastikan hanya satu Dock mengambil alih.

Panel sudah dimulai di kanan HWND Dock. Di `ui/windows/dock-preview.slint`, inset transparan 6 px, empat sudut membulat dan animasi geser membuat panel terlihat lepas.

## 3. Keputusan untuk ditinjau

> [!IMPORTANT]
> 1. Lebar awal 48 px logis sesuai referensi. Slider khusus Dock 40–64 px dengan langkah 1 px berlaku langsung. Ukuran ikon, kapsul dan area klik mengikuti lebar.
> 2. Panel hitam menyatu dengan sisi kanan Dock melalui dua lengkungan cekung. Panel membuka dari tengah ikon, berpindah mengikuti ikon dan menyusut kembali saat ditutup.
> 3. Fokus perubahan visual pada bentuk dan gerak daftar. Judul, jumlah jendela, thumbnail, scroll, klik dan ikon cadangan dipertahankan. Tombol aksi tambahan pada gambar di luar cakupan.

## 4. Dampak dan pemanggil

CodeGraph menelusuri `DockAppBar::register_left` dan `target_dock_rect` ke host Dock. Perubahan hanya untuk Dock Slint mandiri. Pertahankan pemulihan taskbar, watchdog, mutex, mode fallback dan panel tanpa aktivasi. Tidak ada perubahan IPC, event Tauri, dependency atau Overlay.

## 5. Inventaris

- Rust Win32 dan host di [appbar.rs](crates/ethra-win32/src/appbar.rs), [dock.rs](crates/ethra-app/src/dock.rs), [preview.rs](crates/ethra-app/src/dock/preview.rs). Tinjau [taskbar.rs](crates/ethra-win32/src/taskbar.rs) untuk urutan takeover dan pemulihan.
- UI di [dock.slint](ui/windows/dock.slint) dan [dock-preview.slint](ui/windows/dock-preview.slint). Katalog [SETTINGS.md](SETTINGS.md) dibaca [settings.rs](crates/ethra-app/src/settings.rs) dan memakai slider numerik yang tersedia.

## 6. Kontrak dan perilaku

Tambahkan `bloom-dock-width` sebagai string numerik dengan default `"48"`. Batasi nilai saat dibaca dan terapkan perubahan lewat siklus refresh tanpa bergantung pada perubahan daftar aplikasi. Pisahkan lebar logis dari DPI. Pertahankan `bloom-scale` global dan hormati `bloom-dock-preview-enabled`.

Posisi visual mengikuti batas fisik monitor. Negosiasikan ulang reservasi setelah takeover dan saat lebar berubah. Periksa area kerja agar tidak ada ruang ganda. Bila gagal, lepas reservasi yang dibuat dan pulihkan taskbar sesuai mekanisme yang ada. Hindari menimpa reservasi aplikasi lain.

## 7. Fase dan checkpoint

1. **A** — bloom-rust, `appbar.rs` dan `dock.rs`. Koreksi urutan dan hitung ulang posisi. Periksa x monitor, batas kanan area yang dicadangkan dan pemulihan. Commit `fix(dock): [Fase A] sejajarkan dock dengan tepi monitor`.
2. **B** — bloom-rust dan bloom-frontend, `SETTINGS.md`, `dock.rs`, `dock.slint`, `dock/preview.rs`. Sinkronkan slider, geometri dan area hover. Periksa 40, 48 dan 64 px tanpa restart. Commit `feat(dock): [Fase B] atur lebar dock secara langsung`.
3. **C** — bloom-frontend dan bloom-rust, `dock.slint`, `dock-preview.slint`, `dock/preview.rs`. Sambungkan panel tanpa celah atau garis pemisah, sudut kanan membulat, header rapat, aksen status, bayangan lembut dan kartu gelap. Animasikan lebar, tinggi dan posisi dari ikon ke panel dengan easing yang bisa berbalik saat hover cepat. Batasi panel ke layar dan bersihkan area input saat tertutup. Commit `feat(dock): [Fase C] satukan panel thumbnail dengan dock`.
4. **D** — bloom-qa lalu bloom-docs. Audit dan catat hasil setelah PASS. Commit `docs(dock): [Fase D] catat ukuran dan morph dock`.

## 8. Verifikasi

Setiap fase menggunakan Cargo check sesuai crate dan `git diff --check`. QA akhir mencakup build, Clippy seluruh target, pemeriksaan caller serta verifikasi Windows. Jalankan ulang Dock lewat penutupan normal. Bandingkan HWND dan area kerja Windows sebelum dan setelah takeover, perubahan lebar dan penutupan. Periksa posisi x=0 di monitor pengguna, satu/banyak jendela, perpindahan antarikon dan ke kartu, klik, scroll, fokus, serta DPI yang tersedia. Catat batas verifikasi di work doc, work log, modul Dock dan inventaris.
