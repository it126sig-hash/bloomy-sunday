# Migrasi rilis desktop Ethra ke Rust dan Slint

## 1. Identitas

2026-12-22 · #048 · Migrasi Slint · REFACTOR + FEATURE · FULL · lanjutan #039

Laporan setelah persetujuan di `docs/2026-12-22-048-rust-slint-cutover.md`. Baseline audit `534ccd0`. Catat ulang HEAD saat mulai.

## 2. Kondisi awal

Cargo workspace mengecualikan src-tauri. Installer NSIS sudah mengambil versi workspace. Pemeriksaan origin it126sig-hash/bloomy-sunday menemukan satu rilis v0.5.0 tanpa latest.json, tanpa riwayat workflow Slint installer. Versi workspace 0.1.0 memerlukan keputusan versi dan identitas kanal sebelum publikasi.

[CI](https://github.com/it126sig-hash/bloomy-sunday/actions/runs/50996254157) lulus untuk jalur lama. [CodeQL](https://github.com/it126sig-hash/bloomy-sunday/actions/runs/50996255996) gagal membaca workflow run dengan pesan Resource not accessible by integration. Verifikasi izin minimum dan kebijakan repo sebelum mengubahnya. Modul updater core memiliki aturan waktu dan status. Transport, validasi artefak dan integrasi Settings masih harus diselesaikan.

## 3. Keputusan untuk ditinjau

> [!IMPORTANT]
> 1. Batasi migrasi ke desktop. Pertahankan seluruh website/ termasuk dependensi React, lockfile dan aset. Bandingkan hash tree dan status Git sebelum dan sesudah tiap tahap.
> 2. Gunakan kanal rilis Ethra terpisah di origin selama transisi. Pertahankan jalur stabil Tauri dan cegah updater lama mengambil installer yang tidak kompatibel. Tetapkan versi dan minta izin publikasi sebelum push, tag atau rilis ke pengguna.
> 3. Tidak menghapus berkas lama sampai bukti rilis, pemeriksaan pembaruan dan upgrade dari versi sebelumnya tersedia. Instalasi lokal dari dua build simulasi hanya tes pendahuluan.

## 4. Dampak

Audit CodeGraph dan referensi file mencakup launcher, Settings, worker updater, autostart, exit dan restore taskbar, CI, CodeQL, distribusi serta uji migrasi. Pertahankan pengaturan, pin, identitas notifikasi, shortcut, marker crash dan data pengguna. Audit kesetaraan fitur desktop dan catat kekurangan yang harus ditutup sebelum peralihan.

## 5. Inventaris

- Rust dan Slint di Cargo.toml, Cargo.lock, crates/ethra-{core,win32,app,overlay}, ui/.
- Distribusi di .github/workflows/{ci,codeql,slint-installer,release}.yml, installer/, build-installer.ps1 dan scripts/.
- Calon penghapusan bersyarat di src/, src-tauri/, entry HTML desktop, konfigurasi Vite/TypeScript, manifest dan lockfile root. Audit konsumen skrip otomasi lain sebelum menghapus toolchain root.

## 6. Kontrak

Sumber versi tunggal Cargo workspace untuk Ethra. Gunakan metadata versi, target, URL, ukuran dan tanda tangan yang diverifikasi dengan pustaka tepercaya dan kunci publik terpasang sebelum menjalankan installer. Tolak downgrade dan artefak rusak. Uji timeout, jaringan lambat, jadwal otomatis dan pemeriksaan manual. Pastikan penghentian launcher memulihkan AppBar dan taskbar. Pisahkan tanda tangan updater dari identitas notifikasi. Jangan menyimpan kredensial di repo.

## 7. Urutan implementasi

1. A · bloom-rust · CI Windows Rust/Slint dan perbaikan akses CodeQL dengan izin minimum. Pertahankan pemindaian JavaScript website. Verifikasi build, tes, Clippy, workflow dan hasil GitHub. Checkpoint ci(desktop).
2. B · bloom-rust · versioning Cargo, validasi versi installer dan migrasi cakupan tes dockApps serta dockExtras. Uji versi tidak cocok, instalasi baru dan checksum. Checkpoint build(desktop).
3. C1–C3 · bloom-rust dan bloom-frontend · transport dan verifikasi updater, integrasi launcher dan Settings Slint, alat verifikasi kanal. Pisahkan checkpoint per lapisan. Uji kegagalan unduh, signature, rollback dan shutdown. Checkpoint feat(updater).
4. D · bloom-rust · siapkan workflow rilis Ethra tanpa mengganti jalur stabil lama. Audit signing, unggah artefak, manifest dan paket NSIS. Uji installer workflow, instalasi, buka semua panel, autostart, keluar dan uninstall terisolasi. Checkpoint ci(release).
5. E · bloom-qa · setelah otorisasi publikasi, verifikasi rilis Slint yang benar-benar didistribusikan, checksum, metadata updater dan upgrade N−1 melalui Settings sesuai [checklist](RELEASE_CHECKLIST.md). Catat versi, tautan run, hasil dan pemulihan. Jika belum tersedia, hentikan sebelum penghapusan dan pertahankan jalur lama.
6. F · setelah semua syarat lulus, simpan checkpoint sebelum penghapusan. Alihkan CI dan rilis default, hapus desktop Tauri/React lewat daftar path eksplisit per kelompok kecil. Pertahankan aset bersama dan skrip independen. Uji checkout bersih tanpa dependensi frontend desktop. Checkpoint refactor(desktop).
7. G · bloom-docs · perbarui petunjuk pengembangan, checklist, inventaris, modul, log dan laporan sesuai tahap yang benar-benar selesai. Checkpoint docs(migration).

## 8. QA

Setiap fase memakai git diff --check dan pemeriksaan relevan. Jalankan cargo check --locked, cargo clippy --locked --all-targets, cargo test --locked, build release kedua executable dan installer NSIS. Pertahankan pemeriksaan legacy selama jalurnya aktif. QA independen memeriksa referensi tersisa, identitas website terhadap baseline, restore taskbar normal dan crash, serta bukti rilis dan N−1. Pisahkan hasil lokal, CI, dan pengujian desktop nyata. Tiap langkah besar dibagi menjadi perubahan 1–4 berkas dengan checkpoint terverifikasi.
