# #004 (2026-12-14) — penyempurnaan overlay Slint

- Base commit: `76e0fa1`
- Status: PARTIAL — hitungan render Slint mencapai target pada profiling lokal; validasi visual dan presentasi DWM masih pending
- Lingkup: kontur dan animasi panel Alt+Tab serta controls.
- Rencana: [plan #004](./2026-12-14-004-overlay-polish-plan.md)
- Kelanjutan yang diminta: perbaikan kontur mengikuti gambar, validasi visual Windows, dan pengukuran/optimasi berbasis data untuk target 60 fps. Lihat Fase E–H pada plan.

| Fase | Lingkup | Status |
|---|---|---|
| A | Kontur panel dan border | DONE (`f21a574`) |
| B | Animasi dan performa | DONE — scheduler mengikuti refresh; profiling render lulus target lokal |
| C | QA | PARTIAL — gate software PASS; visual Windows dan frame present DWM pending |
| D | Dokumentasi | DONE |
| E | Verifikasi visual Windows | BLOCKED — CUA tidak menemukan HWND overlay untuk screenshot |
| F | Pengukuran animasi 60 fps pada build release | DONE (`a72be3a`) — renderer mencatat 62–65 fps berulang |
| G | Optimasi berdasarkan bottleneck terukur | SKIPPED — target render tercapai; tidak ada bottleneck terukur |
| H | QA dan penutupan lanjutan | PARTIAL — QA software PASS; bukti visual masih dibutuhkan |

## Fase A — kontur panel
- `edge_surface.slint` menggambar kontur terbuka dan sambungan cekung yang dicerminkan; panel Alt+Tab dan controls mempertahankan clipping isi.
- `cargo check --locked`, `bun run build`, dan `git diff --check` lulus; QA dan visual runtime masih tertunda.

## Fase B dan C — performa dan QA
- Slint menjadwalkan redraw sesuai refresh monitor; software renderer dipertahankan untuk menjaga alpha Windows. `--perf-smoke` menampilkan panel Alt+Tab dan membalik status buka/tutup tiap 200 ms tanpa memasang hook keyboard/mouse.
- Mode `--perf-smoke` kini keluar otomatis setelah 30 detik supaya perintah terminal kembali tanpa penutupan manual.
- Pada build release, `SLINT_DEBUG_PERFORMANCE=refresh_lazy,console` mencatat 62–65 frame/detik berulang selama sekitar 38 interval satu detik pada layar 60 Hz. Ini hitungan renderer Slint; presentasi oleh DWM tidak diukur. Tidak ditemukan bottleneck terukur yang membenarkan optimasi tambahan.
- QA software PASS: `cargo check --locked --workspace`, `cargo clippy --locked --workspace`, `cargo test --locked --workspace` (112 tes), serta `git diff --check`. Build release overlay juga lulus.
- Verifikasi kontur, klik/menu, posisi kiri/kanan, monitor/AppBar, dan DPI belum selesai: CUA tidak menemukan HWND overlay untuk screenshot; proses profiler sudah dihentikan.

## Fase D — dokumentasi
- Work log, inventaris, dokumen modul dan work doc disinkronkan. Tidak ada perubahan kontrak settings, IPC atau event; `SETTINGS.md` tidak diubah.

## Ringkasan file tugas
- `ui/panels/edge_surface.slint`, `ui/panels/alttab.slint`, `ui/panels/controls_osd.slint`
- `crates/ethra-overlay/src/main.rs` (`--perf-smoke` opt-in, normal startup tetap memakai bridge hooks)
- `docs/2026-12-14-004-overlay-polish-plan.md`, dokumen ini, `docs/work-log.md`, `docs/code-inventory.md`, `docs/modules/overlay/MODULE.md`

## Catatan checkpoint lanjutan
- Fase F mengukur hitungan render pada build release dan lulus gate software; commit `a72be3a`.
- Perbaikan usability: `--perf-smoke` keluar otomatis setelah 30 detik; build release terisolasi lulus.
- Penutupan keseluruhan masih parsial sampai jendela overlay dapat diverifikasi visual pada Windows.
