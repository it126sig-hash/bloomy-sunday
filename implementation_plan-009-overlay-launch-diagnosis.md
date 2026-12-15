# Plan #009 — Diagnosis Startup Overlay Slint

## Identitas Plan

- **Tanggal Plan:** `2026-12-15`
- **Urutan Plan:** `#009`
- **Tier:** `FULL`
- **Modul/Surface:** `slint-migration`, `ethra-overlay`
- **Tujuan:** Menemukan dan, bila dapat diisolasi, memperbaiki alasan proses Overlay Slint selesai tanpa jendela yang dapat diamati, agar gate manual prasyarat sebelum migrasi Notch dapat dilanjutkan.
- **Status:** `COMPLETED` — diagnosis startup selesai; smoke visual/interaksi tetap manual-pending pada gate #003.
- **Work doc:** `docs/2026-12-15-009-overlay-launch-diagnosis.md`

## Batasan & Keputusan

- Tauri/React tetap host produksi; diagnosis tidak mengubah setting pengguna dan tidak menyentuh taskbar/AppBar.
- Fokus sesi ini adalah reproduksi serta penyebab launch/HWND. Checklist manual domain lain yang membutuhkan perangkat atau interaksi visual tetap dicatat sebagai pending bila tidak terverifikasi.
- Jangan mengubah `implementation_plan.md` dan work doc Notch #002 yang sudah ada; keduanya merupakan file untracked sebelum pekerjaan ini.
- Jika penyebab tidak terbukti dari bukti yang tersedia, catat blocker beserta bukti dan langkah berikut yang konkret, tanpa menebak penyebab.

## Langkah Berurutan

1. Cocokkan launcher, komponen `OverlayWindow`, konfigurasi build dan catatan smoke terakhir dengan implementasi aktual; petakan jalur argumen `--perf-smoke` hingga event loop.
2. Jalankan observasi runtime terisolasi yang dibatasi waktu, rekam command, exit code, proses/jendela yang terlihat dan output diagnostik. Jangan mengubah settings pengguna atau menutup aplikasi pengguna lain.
3. Jika bukti menunjukkan cacat deterministik di kode, buat perbaikan sekecil mungkin pada fase terpisah dan jalankan build/check terarah serta observasi ulang. Jika tidak, dokumentasikan blocker lingkungan/launch dengan tepat.
4. Perbarui work doc #009 dan `docs/work-log.md`; simpulkan apakah gate Overlay sudah lulus atau tetap tertunda. Migrasi Notch #002 hanya dapat dimulai setelah smoke wajib #003 lulus.

## Exit Criteria

- Akar masalah dibuktikan dan diperbaiki, dengan build/check terarah dan jendela Overlay teramati; atau
- blocker yang tidak dapat diselesaikan dari sesi ini dicatat dengan command, exit status, observasi window/proses dan langkah manual tersisa.
- Dokumen #009 menyebut jelas batas verifikasi; tidak ada klaim smoke visual/Windows yang tidak didukung bukti.
