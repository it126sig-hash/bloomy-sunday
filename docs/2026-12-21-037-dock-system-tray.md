# #037 — System Tray dan lonceng Dock

2026-12-21 · Base `2d5dfaa` · [Rencana](../bugfix_plan-037-dock-system-tray.md)

1. A — Rail dan grid Slint.
2. B — Integrasi tray dan notifikasi Windows.
3. C — QA dan dokumentasi.

Fase A menambahkan tombol panah, tab 5 dan grid lima kolom. Cargo check dan diff-check lulus. Fixture WGPU dengan 22 entri contoh menampilkan empat baris penuh dan dua ikon cadangan di baris terakhir. Simulasi input rail 48×900 memicu lonceng di y=836–861 dan keluar di y=870–889. Area klik terpisah.
