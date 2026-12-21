# #033 (2026-12-21) — Area kerja Dock dan render thumbnail

- Base commit `5adc4e1`
- Status COMPLETED dengan batasan resize jendela yang sudah maximized
- [Rencana yang disetujui](../bugfix_plan-033-dock-workarea-preview.md)

1. Sinkronkan area kerja dengan lebar Dock dan pulihkan saat keluar.
2. Stabilkan isi panel setelah animasi morph.
3. Verifikasi build, posisi jendela maximized, render WGPU dan pemulihan.

## Render panel

Tata letak kartu dipisahkan dari clip yang dianimasikan. Isi panel tampil dengan ukuran penuh saat morph selesai. Checkpoint `88551b1`.

Timer Rust mengirim progres morph dan meminta redraw hingga mencapai ukuran penuh. Fixture WGPU pada progres 1 memperlihatkan satu kartu bergambar dan satu kartu dengan ikon cadangan. Hover langsung berulang dan perpindahan cepat antarikon masih perlu diuji. Checkpoint `1a19417`.

## Area kerja Windows

Lease menyimpan batas asli untuk pemulihan normal dan watchdog. Pembaruan tanpa broadcast menghindari perhitungan ulang langsung dari Explorer. Area kerja mengikuti lebar 40→64→40 px. Bingkai DWM jendela yang baru dimaksimalkan terukur di x=40. Taskbar dan batas awal x=48 kembali setelah keluar normal maupun setelah proses uji dihentikan paksa. Checkpoint `9adda72`.

Jendela uji WinForms yang sudah maximized mengikuti perubahan ke x=64. Saat Dock diperkecil lagi, bingkai jendela berhenti di x=48 meski area kerja sudah x=40. Bingkai kembali menempel setelah jendela dimaksimalkan ulang.

## Verifikasi

QA statis lulus untuk Cargo check, Clippy dan pemeriksaan diff. Clippy hanya melaporkan peringatan lama di `audio.rs` dan `weather.rs`.
