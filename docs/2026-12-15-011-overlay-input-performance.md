# Perbaikan input dan animasi Overlay — #011

- Tanggal: 2026-12-15
- Tier: FULL / BUGFIX
- Base commit: 75a6814
- Status: IN_PROGRESS
- Plan: [plan #011](../implementation_plan-011-overlay-input-performance.md)

## Fase

| Fase | Lingkup | Status |
|---|---|---|
| A | Dwell edge statis dan geometri | DONE |
| B | Fokus pencarian dan konteks klik kanan | DONE |
| C | Event loop dan profil animasi nyata | TODO |
| D | QA dan docs | TODO |

## Diagnosis

- Mouse hook memeriksa deadline hanya saat WM_MOUSEMOVE; cursor diam di tepi tidak melewati gate.
- Overlay menerapkan NOACTIVATE tanpa kondisi; fokus internal TextInput tidak memberi fokus keyboard native.
- Klik kanan dan clicked memakai jalur berbeda pada row; perlu gesture yang eksplisit dan koordinat menu saat scroll.
- Benchmark sebelumnya memakai panel kosong; hasil 62–65 render fps belum membuktikan performa daftar aplikasi nyata.

## Hasil dan batas

- Fase A: timer 16 ms pada thread hook, TLS KillTimer cleanup, config versioning, cache geometri 250 ms; physical dan work-area edge keduanya diterima. Check/Clippy/test ethra-win32 PASS (56 tests, 4 regresi dwell/geometri baru), diff-check PASS.
- Checkpoint A: b066af6.
- Fase B: NOACTIVATE dilepas saat AltTab terbuka; pinned open meminta fokus native. Hook melewatkan tombol edit ketika UI memiliki fokus; shortcut Alt+Tab/Alt-release tetap. Row memakai left/right release terpisah, koordinat menu mengikuti scroll, padding drawer menyerap klik. Check dan Clippy ethra-overlay all-targets PASS; visual runtime belum dinyatakan PASS.
- Fase C–D menunggu implementasi/QA. #003 tetap PENDING_MANUAL.
