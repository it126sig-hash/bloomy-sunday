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
