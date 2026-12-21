# #032 (2026-12-21) — Posisi, ukuran dan morph Dock Ethra

- **Base Commit:** `f8513c4`
- **Status Keseluruhan:** COMPLETED
- **Modul:** dock · BUGFIX + FEATURE + UI_POLISH · FULL
- [Rencana disetujui](../bugfix_plan-032-dock-edge-morph.md)

## 1. Tujuan

Rapatkan Dock ke tepi layar, ubah lebar lewat pengaturan 40–64 px (default 48 px), satukan thumbnail dengan animasi morph.

## 2. Fase

1. A — Posisi dan reservasi (bloom-rust) DONE
2. B — Lebar dinamis (bloom-rust, bloom-frontend) DONE
3. C — Panel menyatu (bloom-frontend, bloom-rust) DONE
4. D — QA PASS, dokumentasi DONE

## 3. Log

### QA dan 3B — Pemulihan taskbar `7c2f843`
- QA menemukan 16 percobaan gagal dapat membiarkan lease aktif. dock.rs kini menutup normal saat posisi gagal stabil atau HWND hilang setelah takeover dan menahan lebar lama bila resize ditolak.
- QA ulang PASS, build, check, Clippy dan diff-check terarah PASS. Build akhir berjalan pada x=0 lebar 48, area kerja mulai x=48. CodeGraph PASS. Dua peringatan lama di `audio.rs` dan `weather.rs`. Suite tes tidak dijalankan. Hover cepat dan scroll langsung, variasi DPI serta injeksi kegagalan belum diuji.

### C — Morph `c43f772`
- Panel menyatu di x=0 relatif ke tepi kanan Dock. Tinggi dan posisi mengikuti ikon. Frame 245/550/705 ms pada fixture dua kartu menunjukkan lengkungan dan konten terpotong sesuai batas setelah perbaikan. Build, check dan diff-check terarah PASS.
- Eksperimen B2 dibatalkan dan taskbar.rs dikembalikan ke checkpoint B. Explorer mempertahankan status awal 0. Lebar 40 px dapat menyisakan 8 px di kanan Dock pada desktop ini.

### B — Slider dan skala `8aa754b`
- Katalog SETTINGS.md menyediakan lebar 40–64 px. Dock dan preview mengikuti lebar aktual dan pengaturan preview.
- Check dan build PASS. Dengan fixture pengaturan, lebar satu proses berubah 48→64→48→40 px di x=0. Area kerja pada 40 masih x=48 akibat reservasi Explorer. Pengaturan dikembalikan dan taskbar pulih setelah close.

### A — Posisi dan reservasi `266b5bd`
- dock.rs menempatkan HWND di origin monitor. appbar.rs hanya meminta sisa ruang setelah takeover.
- Check, build dan diff-check terarah PASS. Pada Windows 1920×1200, Dock x=0 lebar 64, area kerja x=64. Close normal mengembalikan taskbar kiri 48 px dan area kerja x=48.

## 4. Ringkasan File Final

- Posisi, lebar dan pemulihan taskbar di `crates/ethra-app/src/dock.rs` dan `crates/ethra-win32/src/appbar.rs`.
- Geometri dan animasi di `crates/ethra-app/src/dock/preview.rs`, `ui/windows/dock.slint` dan `ui/windows/dock-preview.slint`.
- Katalog dan rencana di `SETTINGS.md` dan `bugfix_plan-032-dock-edge-morph.md`.
- Dokumentasi di `docs/2026-12-21-032-dock-edge-morph.md`, `docs/work-log.md`, `docs/modules/dock/MODULE.md` dan `docs/code-inventory.md`.
