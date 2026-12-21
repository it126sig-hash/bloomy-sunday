# #032 (2026-12-21) — Posisi, ukuran dan morph Dock Ethra

- **Base Commit:** `f8513c4`
- **Status Keseluruhan:** IN_PROGRESS
- **Modul:** dock · BUGFIX + FEATURE + UI_POLISH · FULL
- [Rencana disetujui](../bugfix_plan-032-dock-edge-morph.md)

## 1. Tujuan

Rapatkan Dock ke tepi layar, ubah lebar lewat pengaturan 40–64 px (default 48 px), satukan thumbnail dengan animasi morph.

## 2. Fase

1. A — Posisi dan reservasi (bloom-rust) DONE
2. B — Lebar dinamis (bloom-rust, bloom-frontend) DONE
3. C — Panel menyatu (bloom-frontend, bloom-rust) DONE
4. D — QA dan dokumentasi TODO

## 3. Log

### C — Morph setelah B `8aa754b`
- Panel menyatu di x=0 relatif ke tepi kanan Dock. Tinggi dan posisi mengikuti ikon. Frame 245/550/705 ms pada fixture dua kartu menunjukkan lengkungan dan konten terpotong sesuai batas setelah perbaikan. Build, check dan diff-check terarah PASS.
- Eksperimen B2 dibatalkan dan taskbar.rs dikembalikan ke checkpoint B. Explorer mempertahankan status awal 0. Lebar 40 px dapat menyisakan 8 px di kanan Dock pada desktop ini.

### B — Slider dan skala setelah A `266b5bd`
- Katalog SETTINGS.md menyediakan lebar 40–64 px. Dock dan preview mengikuti lebar aktual dan pengaturan preview.
- Check dan build PASS. Satu proses berubah 48→64→48→40 px di x=0. Area kerja pada 40 masih x=48 akibat reservasi Explorer, ditangani di B2. Taskbar pulih setelah close.

### A — Posisi dan reservasi
- dock.rs menempatkan HWND di origin monitor. appbar.rs hanya meminta sisa ruang setelah takeover.
- Check, build dan diff-check terarah PASS. Pada Windows 1920×1200, Dock x=0 lebar 64, area kerja x=64. Close normal mengembalikan taskbar kiri 48 px dan area kerja x=48.
