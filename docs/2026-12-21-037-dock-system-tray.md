# #037 — System Tray dan lonceng Dock

2026-12-21 · Base `2d5dfaa` · [Rencana](../bugfix_plan-037-dock-system-tray.md)

1. A — Rail dan grid Slint.
2. B — Integrasi tray dan notifikasi Windows.
3. C — QA dan dokumentasi.

Fase A menambahkan tombol panah, tab 5 dan grid lima kolom. Cargo check dan diff-check lulus. Fixture WGPU dengan 22 entri contoh menampilkan empat baris penuh dan dua ikon cadangan di baris terakhir. Simulasi input rail 48×900 memicu lonceng di y=836–861 dan keluar di y=870–889. Area klik terpisah.

Fase B menghubungkan grid ke worker tray Windows. Pembacaan lokal menemukan 22 entri dan 22 ikon. Worker memproses aktivasi dan menu konteks melalui UI Automation. Dock menunggu worker selesai sebelum melepas taskbar. Lonceng menjadwalkan Win+N setelah panel ditutup, di luar callback Slint, dengan jeda antarklik 450 ms.

QA menemukan risiko taskbar transparan setelah crash serta klik simulasi yang bisa mengenai Dock. Pemeriksaan ulang lulus setelah Dock melewati perubahan gaya Explorer dan klik fisik. Aplikasi tanpa dukungan aktivasi UI Automation dapat mengembalikan kesalahan. Taskbar asli bisa terlihat sebentar selama interaksi.

Uji manual tersisa di Windows dengan `ethra-app --dock`

1. Buka panah, pindah tab lalu kembali. Periksa morph dan refresh ikon.
2. Klik kiri dan kanan ikon, tutup menu dan periksa pemulihan taskbar setelah keluar.
3. Klik lonceng saat panel tertutup dan terbuka, lalu klik cepat berulang. Pastikan pusat notifikasi terbuka dan Dock tetap berjalan. Crash awal belum berhasil direproduksi.

Fase C memverifikasi 68da0bf dan 8df9467. Cargo check, Clippy, 141 tes (59 + 82), build debug ethra-app dan diff-check lulus. Dua peringatan Clippy lama di audio.rs dan weather.rs.
