# Perbaikan input dan animasi Overlay — #011

- Tanggal: 2026-12-15
- Tier: FULL / BUGFIX
- Base commit: 75a6814
- Status: COMPLETED — QA software dan manual edge/search/menu/kelancaran visual PASS; cadence DWM belum diukur dan gate manual luas #003 tetap PENDING_MANUAL.
- Plan: [plan #011](../implementation_plan-011-overlay-input-performance.md)

## Fase

| Fase | Lingkup | Status | Checkpoint |
|---|---|---|---|
| A | Dwell edge statis dan geometri | DONE | b066af6 |
| B | Fokus pencarian dan konteks klik kanan | DONE | 054fa58 |
| C | Event loop dan profil animasi nyata | SOFTWARE DONE; profil release PASS | cc23e3a |
| D | QA dan docs | SOFTWARE PASS; docs final | commit docs oleh Orchestrator |
| 3B | Renderer Direct3D dan default produksi dengan fallback | DONE; manual smoothness PASS | eksperimen 092dd4a; default 9e940ca |

## Diagnosis

- Mouse hook memeriksa deadline hanya saat WM_MOUSEMOVE; cursor diam di tepi tidak melewati gate.
- Overlay menerapkan NOACTIVATE tanpa kondisi; fokus internal TextInput tidak memberi fokus keyboard native.
- Klik kanan dan clicked memakai jalur berbeda pada row; perlu gesture yang eksplisit dan koordinat menu saat scroll.
- Benchmark sebelumnya memakai panel kosong; hasil 62–65 render fps belum membuktikan performa daftar aplikasi nyata.

## Hasil dan batas

- Fase A: timer 16 ms pada thread hook, TLS KillTimer cleanup, config versioning, cache geometri 250 ms; physical dan work-area edge keduanya diterima. Check/Clippy/test ethra-win32 PASS (56 tests, 4 regresi dwell/geometri baru), diff-check PASS.
- Checkpoint A: b066af6.
- Fase B: NOACTIVATE dilepas saat AltTab terbuka; pinned open meminta fokus native. Hook melewatkan tombol edit ketika UI memiliki fokus; shortcut Alt+Tab/Alt-release tetap. Row memakai left/right release terpisah, koordinat menu mengikuti scroll, padding drawer menyerap klik. Check dan Clippy ethra-overlay all-targets PASS; visual runtime belum dinyatakan PASS.
- Checkpoint B: 054fa58.
- Fase C: enumerasi native dan ekstraksi ikon dijalankan satu worker dengan mailbox latest-request; UI menampilkan panel segera, lalu pencarian memakai ulang row dan Image Slint. Generation guard menolak hasil lama setelah close/reopen; cycle dan confirm saat loading diantrikan. Worker dibatalkan dan di-join saat shutdown.
- QA menemukan lalu memperbaiki dua race: pencarian yang diketik atau dikosongkan sebelum load selesai harus memilih hasil pertama; penutupan panel mengembalikan fokus sebelumnya hanya bila Overlay masih memegang foreground, sehingga tidak menimpa aplikasi yang sudah dipilih.
- QA independen software PASS: workspace check, Clippy seluruh target tanpa warning, 131 tes (15 app, 58 core, 2 overlay, 56 Win32), Tauri compatibility check, dan diff-check.
- Profil release final `--perf-smoke` berjalan 30 detik dengan animasi berkelanjutan dan sembilan baris aplikasi nyata: Slint mencatat 63–65 render fps. Maximum UI timer gap 76.84 ms; angka itu bukan waktu frame DWM dan profil ini tidak membuktikan presentasi DWM 60 fps atau kelancaran visual tanpa hitch. Hasil historis 62–65 fps memakai panel kosong; profil awal #011 dengan sembilan aplikasi mencatat 30–31 render fps karena menyertakan jeda animasi dan bukan pembanding animasi berkelanjutan.
- Build release terbaru berhasil dibuat pada `target/release/ethra-overlay.exe`. Mode smoke tidak memasang hooks atau mengambil alih foreground; aplikasi Bloom yang sedang berjalan tidak dihentikan.
- Pembaruan manual 2026-12-17: user mengonfirmasi edge trigger, search dan menu klik kanan PASS. Setelah user masih merasakan sekitar 30 fps pada software, uji dev hybrid dengan `ETHRA_OVERLAY_RENDERER=femtovg-wgpu` dikonfirmasi lebih halus/oke; transparansi tidak dilaporkan bermasalah. Ini bukti kelancaran visual pengguna, bukan pengukuran cadence DWM tepat 60 Hz.
- Default produksi Overlay kini FemtoVG-WGPU/Direct3D. Bila default gagal diinisialisasi tanpa env override, startup mencoba software. Override eksplisit `ETHRA_OVERLAY_RENDERER=software` atau `femtovg-wgpu` tetap dihormati. Check/Clippy Overlay seluruh target, build debug/release, dan QA independen ulang PASS. Gate manual luas #003 tetap PENDING_MANUAL.

## Log finalisasi

### 2026-12-17 — Fase D — Sinkronisasi hasil

- Work log, module Overlay, inventaris, dan plan #011 mencatat checkpoint, worker baru, QA software dan profil release pada `cc23e3a` (exit 0).
- Workspace check/Clippy seluruh target dan 131 tes PASS; Tauri compatibility check serta diff-check PASS. Setelah penyesuaian benchmark, check/Clippy Overlay dan dua regresi kembali PASS.
- Manual #011 kini mengonfirmasi edge/search/menu serta kelancaran animasi WGPU. Exact DWM cadence belum diukur; gate #003 tetap PENDING_MANUAL untuk smoke domain native/lifecycle yang lebih luas.

### 2026-12-17 — Fase 3B/4 — Renderer produksi setelah konfirmasi manual

- Eksperimen FemtoVG-WGPU/Direct3D (`092dd4a`) mendapat konfirmasi manual user: edge/search/menu berfungsi dan animasi dev hybrid dengan override WGPU terasa lebih halus; transparansi tidak dilaporkan bermasalah.
- Profil WGPU pada 10 window row nyata mencatat 28 sampel render internal: 26x 60 fps, 1x 53 fps, dan 1 sampel awal 0 fps. Maximum UI timer gap 2103 ms; log tidak menentukan kapan gap terjadi dan bukan pengukuran DWM. Pengamatan visual user tetap PASS.
- Renderer default dipindah ke WGPU (`9e940ca`) dengan fallback software hanya untuk kegagalan inisialisasi default tanpa override. QA check/Clippy seluruh target Overlay, build debug/release dan audit independen ulang PASS.
- Status #011 selesai untuk empat perbaikan yang dilaporkan; exact DWM cadence/present-rate belum diukur. Sisa checklist domain native/lifecycle #003 tetap PENDING_MANUAL.

## Ringkasan file final

- `crates/ethra-win32/src/mouse.rs` — dwell timer, cache geometri, dan regresi batas monitor.
- `crates/ethra-win32/src/alttab.rs` — koordinasi keyboard hook dengan fokus Slint.
- `crates/ethra-overlay/src/bridge/mod.rs` — native activation/focus untuk pencarian.
- `ui/panels/alttab.slint` — gesture klik kanan/kiri serta posisi menu saat scrolling.
- `crates/ethra-overlay/src/bridge/alttab.rs` — cache UI, state loading, menu, pemulihan fokus dan perf smoke.
- `crates/ethra-overlay/src/bridge/alttab/loader.rs` — worker load native terbatas dan cancellation.
- `crates/ethra-overlay/src/main.rs` — entry perf smoke dengan daftar nyata, default FemtoVG-WGPU/Direct3D, fallback software dan env override renderer.
- `crates/ethra-overlay/Cargo.toml` serta `Cargo.lock` — dukungan dependency renderer WGPU.
- Plan #011, work doc ini, `docs/work-log.md`, `docs/modules/overlay/MODULE.md`, dan `docs/code-inventory.md` — dokumentasi hasil dan batas runtime.
