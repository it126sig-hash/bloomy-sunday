# Plan #004: perbaikan visual dan performa overlay Slint

- Tanggal: 2026-12-14
- Area: overlay dan Alt+Tab; UI_POLISH / FULL (kelanjutan permintaan)
- Dasar awal: `76e0fa1`; checkpoint yang sudah ada: `f21a574` (kontur), `89675b5` (dokumentasi)

## Tujuan dan hasil yang diminta

1. Selesaikan bentuk panel seperti gambar: keempat sudut panel dibentuk dengan benar; sudut di sambungan tepi layar melengkung ke dalam; border hanya mengikuti kontur yang tidak menempel ke tepi.
2. Capai animasi yang berjalan mulus pada 60 fps bila perangkat dan layar mendukungnya. Ukur hasil di runtime; jangan menganggap interval animasi atau refresh scheduling sebagai bukti FPS. **Hasil profiling lokal:** renderer Slint menghasilkan 62–65 fps pada layar 60 Hz.
3. Pertahankan transparansi overlay, Alt+Tab kiri/kanan, klik/menu, clipping isi dan jalur kontrol yang sudah ada.

## Keputusan dan batasan

- `f21a574` sudah menambahkan `EdgeSurface` serta menghubungkannya ke Alt+Tab dan controls; audit QA statis lulus. Validasi visual Windows tetap terbuka.
- Mode opt-in `--perf-smoke` pada `crates/ethra-overlay/src/main.rs` mengulang buka/tutup panel setiap 200 ms, melewati hook, lalu keluar otomatis setelah 30 detik. Normal startup tetap memakai bridge seperti sebelumnya.
- Slint 1.19.1 menjadwalkan redraw mengikuti refresh monitor dan software renderer memakai partial repaint. Renderer software dipilih karena renderer GPU sebelumnya kehilangan alpha setelah resize. Jangan mengganti renderer sebelum smoke test transparansi dan resize.
- FPS harus diukur pada build release dengan animasi berulang selama beberapa detik. Gunakan `SLINT_DEBUG_PERFORMANCE=refresh_lazy,console` sebagai hitungan frame Slint, catat refresh rate, resolusi, DPI, dan rentang hasil. Nilai tersebut mengukur render Slint, bukan presentasi DWM.
- Jika pengukuran menunjukkan frame drop, ukur profiling sebelum mengubah kode. Kandidat yang diperiksa adalah enumerasi jendela dan pembacaan ikon pada event loop saat panel dibuka atau pencarian berubah. Optimasi harus mempertahankan urutan event dan perilaku buka/tutup.

## Fase lanjutan

1. **Fase E — verifikasi visual:** belum selesai. CUA tidak menemukan HWND overlay untuk screenshot meski proses benchmark berjalan. Lanjutkan ketika jendela target dapat ditangkap; periksa Alt+Tab kiri/kanan, controls, keempat lengkungan, border terbuka, animasi, interaksi, AppBar dan DPI.
2. **Fase F — ukur 60 fps:** selesai untuk hitungan renderer. Build release dengan `SLINT_DEBUG_PERFORMANCE=refresh_lazy,console` mencatat 62–65 fps pada beberapa puluh interval satu detik; layar terdeteksi 60 Hz. Metrik ini bukan pengukuran presentasi DWM.
3. **Fase G — optimasi berbasis hasil:** dilewati karena hitungan render mencapai target dan tidak ada bottleneck yang terukur. Jangan menyimpulkan performa DWM tanpa pengukuran terpisah.
4. **Fase H — QA dan penutupan:** check, Clippy, 112 tes workspace, build release dan diff-check lulus. Penutupan keseluruhan tetap parsial sampai pemeriksaan visual runtime selesai.

Status pekerjaan #004 tetap **PARTIAL** hingga validasi visual runtime selesai. Target hitungan render Slint telah tercapai pada pengukuran lokal; presentasi frame DWM belum diukur dan tidak boleh diklaim dari metrik tersebut.
