# #033 (2026-12-21) — Area kerja Dock dan render thumbnail

- Base commit `5adc4e1`
- Status IN_PROGRESS
- [Rencana yang disetujui](../bugfix_plan-033-dock-workarea-preview.md)

1. Sinkronkan area kerja dengan lebar Dock dan pulihkan saat keluar.
2. Stabilkan isi panel setelah animasi morph.
3. Verifikasi build, posisi jendela maximized, render WGPU dan pemulihan.

## Render panel

Pisahkan tata letak kartu dari clip yang dianimasikan. Isi panel tampil dengan ukuran penuh saat morph selesai. Cargo check dan diff-check lulus.
