# Perbaikan input dan animasi Overlay — plan #011

- Tanggal: 2026-12-15
- Tier: FULL / BUGFIX
- Base: 75a6814
- Otorisasi: kelanjutan permintaan user memperbaiki Overlay dan menjalankan pekerjaan.

1. Fase A: perbaiki dwell edge yang bergantung WM_MOUSEMOVE dengan timer di thread hook; uji cursor diam, keluar band, kiri/kanan, config disable, dan teardown. File utama `crates/ethra-win32/src/mouse.rs`.
2. Fase B: fokus keyboard Overlay hanya ketika panel interaktif memerlukannya; cegah NOACTIVATE dipasang ulang saat mengetik. Pisahkan klik kiri pemilihan dari klik kanan menu dan pastikan posisi menu mengikuti row saat scroll. File `crates/ethra-overlay/src/bridge/{mod,alttab}.rs` dan `ui/panels/alttab.slint`, helper Win32 bila dibutuhkan.
3. Fase C: hilangkan pekerjaan native/ikon yang menghalangi event loop saat panel dibuka dan pencarian; profil animasi dengan data nyata. Gunakan worker terbatas dan cache, bukan memperpendek durasi. Target 60 fps pada layar 60 Hz; laporkan render FPS terpisah dari DWM dan jangan klaim jaminan 60 fps tanpa bukti.
4. Fase D: QA independen check/Clippy/tests workspace dan Tauri compatibility bila shared Win32 berubah, build release, regression input/edge. Checkpoint commit selektif tiap fase terverifikasi. Dokumentasikan hasil serta batas visual/runtime di work log, module Overlay, dan work doc #011.

## Invariant dan gate

- Settings, IPC/event, taskbar/AppBar cleanup tetap kompatibel. Hook/timer/worker tidak bocor saat shutdown.
- Urutan fase kecil, 1–4 file per tanggung jawab. Hanya Orchestrator yang commit.
- Klik kanan tidak fokus/confirm target, menu memiliki Close dan Run another instance. Search menerima teks. Cursor berhenti di tepi tetap memicu setelah dwell.
- Tidak menyentuh file untracked Notch #002 atau tab Slide/Elemen yang dibatalkan.

## Progres dan verifikasi

- A DONE (`b066af6`): stationary dwell dan geometri monitor/AppBar; 4 regresi baru.
- B DONE (`054fa58`): native search focus dan pemisahan gesture konteks.
- C SOFTWARE DONE (`cc23e3a`): worker `bridge/alttab/loader.rs`, cache row/Image, stale-load guard dan pemulihan foreground. Profil release 30 detik dengan sembilan row window nyata dan animasi berkelanjutan mencatat 63–65 Slint render fps, exit 0; maximum UI timer gap 76.84 ms bukan waktu frame DWM.
- D QA SOFTWARE PASS: workspace check/Clippy seluruh target tanpa warning, 131 tes, Tauri compatibility check dan diff-check; check/Clippy Overlay dan dua regresi kembali PASS setelah penyesuaian benchmark. Implementasi dan profil render selesai; validasi visual/interaksi dan DWM tetap pending. Gate #003 tetap PENDING_MANUAL.

## Addendum 2026-12-17 — hasil uji animasi manual dan tindak lanjut

User mengonfirmasi edge trigger, search, dan menu klik kanan sudah berfungsi. Animasi terasa sekitar 30 fps meski profiler Slint mencatat 63–65 render fps. Hal ini menunjukkan pengukuran render internal sebelumnya tidak mewakili cadence yang dipresentasikan desktop.

1. Audit jalur presentasi Windows pinned ke Slint 1.19.1. `refresh_lazy` menghitung frame yang dirender saat UI berubah; backend Overlay saat ini memaksa software renderer dan animasi mengubah posisi panel fullscreen.
2. Uji renderer Direct3D (`femtovg-wgpu`) lewat `ETHRA_OVERLAY_RENDERER=femtovg-wgpu`. Setelah user mengonfirmasi animasi lebih halus pada dev hybrid, jadikan FemtoVG-WGPU default produksi. Jika tidak ada env override dan inisialisasi WGPU gagal, fallback ke software; override eksplisit `software` atau `femtovg-wgpu` tetap didukung.
3. QA check/Clippy/release build dan jalankan perf smoke kedua mode bila memungkinkan. Minta verifikasi visual animasi dan transparansi di build baru; jangan menandai gate 60 fps selesai hanya dari internal Slint counter.

Diagnosis berkeyakinan tinggi tetapi belum dikonfirmasi sebagai DWM present-rate: laporan upstream Slint #15023 pada software renderer Windows 1.19 menyebut GDI `BitBlt` dan timer frame berbasis milidetik sebagai penyebab tearing/stutter. Uji manual pengguna mengonfirmasi dampak aktual. Keputusan renderer produksi mengikuti uji WGPU pada desktop pengguna.

### Hasil addendum 2026-12-17

- Manual PASS dari user: edge trigger, search, menu klik kanan, serta kelancaran visual pada dev hybrid dengan `ETHRA_OVERLAY_RENDERER=femtovg-wgpu`; transparansi tidak dilaporkan bermasalah.
- Eksperimen renderer `092dd4a` dilanjutkan default produksi `9e940ca`: `crates/ethra-overlay/src/main.rs` memakai FemtoVG-WGPU/Direct3D dengan fallback software saat inisialisasi default gagal. `crates/ethra-overlay/Cargo.toml` dan `Cargo.lock` memuat dukungan renderer; env override mempertahankan pilihan eksplisit.
- Check, Clippy seluruh target Overlay, build debug/release, dan QA independen ulang PASS. Cadence/present-rate DWM tepat 60 Hz belum diukur; kelulusan visual berasal dari konfirmasi pengguna. Gate manual yang lebih luas pada #003 tetap PENDING_MANUAL.
