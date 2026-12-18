# #019 — perbaiki tampilan notch idle sesuai referensi

- **Tanggal plan:** 2026-12-18
- **Urutan plan:** #019 (lanjutan dari #018 di `docs/work-log.md`)
- **Modul/surface:** notch Slint mandiri (`ethra-app --notch`)
- **Mode dan tier:** BUGFIX + UI_POLISH / FULL
- **Work doc saat implementasi:** `docs/2026-12-18-019-notch-idle-reference.md`
- **Status:** implementasi selesai; QA software dan smoke Windows utama PASS (rincian batas uji di work doc)

## 1. Tujuan dan penyebab

Pada gambar 1, idle notch tampak sebagai pill abu-abu gelap yang lebar dan tinggi, dengan tanggal di tengah dan indikator kecil di kanan. Gambar 2 memperlihatkan badan hitam yang menempel ke tepi atas, jauh lebih rendah dan ringkas, bahu melengkung, bayangan lembut di bawah, indikator ungu di kiri, tanggal/jam putih tebal, serta lonceng dengan angka unread merah di kanan. Ukuran visual pada tangkapan layar sekitar 235 × 30 px untuk badan hitam; ukuran final perlu dicocokkan pada DPI monitor saat smoke test.

Penyebab yang sudah ditemukan:

1. Ukuran idle 280 × 56 dikunci di `crates/ethra-app/src/notch.rs:997-1000` dan `ui/windows/notch.slint:13-14`; tes Rust di `notch.rs:2522-2524` juga mengharapkan ukuran lama.
2. Path di `ui/windows/notch.slint:93-119` masih memakai bahu hingga `y=32` dan radius bawah 20 yang mengikuti tinggi window 56. Fill memakai `EthraTheme.surface-bg` (`ui/theme/tokens.slint:6`, hitam 80% opacity), sehingga tampak abu pada wallpaper terang.
3. Header idle di `ui/windows/notch.slint:135-195` setinggi 40 px dengan padding 8 px. Tanggal 11 px memakai warna sekunder dan berada sebelum indikator. Badge notifikasi masih dot 6 px, bukan angka unread.

## 2. Keputusan visual untuk ditinjau

> [!IMPORTANT]
> Rencana ini memakai gambar 2 sebagai acuan idle pada posisi atas. Ukuran badan, bayangan, warna, urutan indikator, dan tipografi akan dibandingkan pada tangkapan layar Windows dengan skala yang sama. Angka `38` di referensi adalah contoh data: badge harus menampilkan `notification-unread-count` aktual. Tampilan panel terbuka dan posisi bawah tetap berfungsi dengan geometri yang sesuai.

1. Gunakan warna hitam pekat khusus badan idle notch; jangan mengubah token surface global karena dipakai panel lain.
2. Pindahkan kelompok indikator ke kiri tanggal. Tampilkan ring/status, pulse media jika aktif, dan chevron kecil sesuai referensi. Pertahankan data media, Shelf, dan unread yang sudah tersedia; keadaan tanpa media/unread tidak menyisakan ruang kosong. Batasi angka badge yang panjang (misalnya `99+`) agar layout tetap muat.
3. Tampilkan tanggal/jam putih dan lebih tebal. Samakan separator dan format jam pada referensi hanya untuk label idle, tanpa mengubah format kalender/panel lain.
4. Sediakan ruang bayangan di bawah badan hitam tanpa membuat area transparan mengganggu hover atau klik di luar. Jika perlu, pisahkan ukuran window native dari ukuran badan yang digambar.

## 3. Cakupan dan kontrak

| File | Perubahan yang direncanakan |
|---|---|
| `crates/ethra-app/src/notch.rs` | Ukuran/posisi native idle, keselarasan morph dan pointer containment, format label idle bila diperlukan, serta tes geometri. |
| `ui/windows/notch.slint` | Preferred size, path idle, bayangan, warna lokal, tata letak indikator, tanggal, dan badge unread. |
| `ui/theme/tokens.slint` | Dibaca sebagai acuan; tidak direncanakan untuk diubah. |

`notch_window_size` dipakai oleh target morph dan pemeriksaan pointer pada `notch.rs:1033-1105`; resize/posisi animasi berlangsung di `notch.rs:1733-1791`. Karena itu ukuran native, ukuran Slint, dan area interaksi harus tetap sinkron pada 100% dan skala DPI lain. Tidak ada perubahan yang direncanakan pada IPC, event, key `bloom-*`, dependensi, AppBar, atau jalur shutdown.

## 4. Langkah eksekusi berurutan

1. **Inisialisasi setelah plan disetujui**: buat `docs/2026-12-18-019-notch-idle-reference.md` dengan base commit dan status fase; jangan mengubah dokumen lain pada tahap ini.
2. **Fase A — geometri native** (`bloom-rust`; `crates/ethra-app/src/notch.rs`): tetapkan dimensi idle dari badan referensi dan kebutuhan bayangan, perbarui target morph dan tes ukuran/posisi. Verifikasi `cargo check --locked -p ethra-app`, `cargo test --locked -p ethra-app`, dan `git diff --check`; buat checkpoint commit terpisah setelah lulus.
3. **Fase B — gambar dan isi idle** (`bloom-frontend`; `ui/windows/notch.slint`, dan `notch.rs` hanya bila label idle perlu data terformat): gambar kontur yang menempel tepi atas dengan bahu/radius sesuai tinggi baru, hitam pekat dan bayangan; susun indikator kiri, tanggal/jam, serta badge angka kanan. Sesuaikan padding agar teks tidak terpotong saat morph. Verifikasi `cargo check --locked -p ethra-app` dan `git diff --check`; buat checkpoint commit.
4. **Fase C — QA independen** (`bloom-qa`, tanpa edit): jalankan `cargo check --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app`, audit caller CodeGraph, dan `git diff --check`. Jika gagal, perbaiki penyebabnya dan ulangi gate.
5. **Fase D — smoke visual Windows**: jalankan `cargo run --locked -p ethra-app -- --notch`; bandingkan screenshot pada skala yang sama dengan gambar 2. Periksa tepi atas tanpa celah, lebar/tinggi badan, bahu, hitam/bayangan, alignment teks/ikon, badge 0/1/banyak, media aktif/tidak aktif, Shelf, hover masuk/keluar, klik untuk fokus, klik luar, morph ke semua tab, monitor/DPI lain, dan posisi bawah bila tersedia. Catat hasil manual sebagai PASS atau sisa gap yang konkret.
6. **Fase E — dokumentasi** (`bloom-docs`, setelah QA PASS): finalisasi work doc #019, tambah hasil nyata ke `docs/work-log.md` dan Change Log `docs/modules/notch/MODULE.md`; perbarui `docs/code-inventory.md` hanya bila peta file/perintah/kontrak berubah signifikan. Buat checkpoint docs secara selektif tanpa memasukkan perubahan lain yang sudah ada di working tree.

## 5. Kriteria selesai

- Pada idle atas, bentuk dan isi mengikuti gambar 2 pada DPI pengujian: badan ringkas menempel layar, tidak ada hairline, kontras hitam, indikator kiri, tanggal/jam jelas, dan badge angka aktual di kanan.
- Tidak ada clipping atau area hover tak terduga; morph dan panel terbuka tetap berfungsi.
- Gate Rust, audit caller, dan smoke visual yang disebut di atas dicatat dengan hasilnya.
