# Perbaikan input dan animasi Overlay — #011

- Tanggal: 2026-12-15
- Tier: FULL / BUGFIX
- Base commit: 75a6814
- Status: SOFTWARE COMPLETE; visual/runtime manual PENDING
- Plan: [plan #011](../implementation_plan-011-overlay-input-performance.md)

## Fase

| Fase | Lingkup | Status | Checkpoint |
|---|---|---|---|
| A | Dwell edge statis dan geometri | DONE | b066af6 |
| B | Fokus pencarian dan konteks klik kanan | DONE | 054fa58 |
| C | Event loop dan profil animasi nyata | SOFTWARE DONE; profil release PASS | cc23e3a |
| D | QA dan docs | SOFTWARE PASS; docs final | commit docs oleh Orchestrator |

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
- Visual/interaksi pada desktop serta presentasi DWM 60 fps belum dinyatakan PASS. #003 tetap PENDING_MANUAL.

## Log finalisasi

### 2026-12-17 — Fase D — Sinkronisasi hasil

- Work log, module Overlay, inventaris, dan plan #011 mencatat checkpoint, worker baru, QA software dan profil release pada `cc23e3a` (exit 0).
- Workspace check/Clippy seluruh target dan 131 tes PASS; Tauri compatibility check serta diff-check PASS. Setelah penyesuaian benchmark, check/Clippy Overlay dan dua regresi kembali PASS.
- Status #003 tetap PENDING_MANUAL; interaksi edge/search/menu dan presentasi DWM belum diklaim lulus lewat observasi visual.

## Ringkasan file final

- `crates/ethra-win32/src/mouse.rs` — dwell timer, cache geometri, dan regresi batas monitor.
- `crates/ethra-win32/src/alttab.rs` — koordinasi keyboard hook dengan fokus Slint.
- `crates/ethra-overlay/src/bridge/mod.rs` — native activation/focus untuk pencarian.
- `ui/panels/alttab.slint` — gesture klik kanan/kiri serta posisi menu saat scrolling.
- `crates/ethra-overlay/src/bridge/alttab.rs` — cache UI, state loading, menu, pemulihan fokus dan perf smoke.
- `crates/ethra-overlay/src/bridge/alttab/loader.rs` — worker load native terbatas dan cancellation.
- `crates/ethra-overlay/src/main.rs` — entry perf smoke dengan daftar nyata.
- Plan #011, work doc ini, `docs/work-log.md`, `docs/modules/overlay/MODULE.md`, dan `docs/code-inventory.md` — dokumentasi hasil dan batas runtime.
