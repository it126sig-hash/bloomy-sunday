# #016 (2026-12-17) — Log Progres & Debugging: Hover dan shell idle Notch

- **Urutan Plan:** `#016`
- **Tanggal Mulai:** `2026-12-17`
- **Base Commit:** `66e2536`
- **Modul / Surface Terkait:** `notch` / Slint
- **Mode Tugas:** `BUGFIX + UI_POLISH` / `FULL`
- **Plan:** [Plan #016](./2026-12-17-016-notch-hover-shell-plan.md)
- **Status Keseluruhan:** `IN_PROGRESS`

## 1. Tujuan & Keputusan

1. Mengganti idle kapsul menjadi surface kecil seperti Alt+Tab yang bersudut dan tetap menempel di tengah tepi atas.
2. Memperbaiki flicker saat pointer memasuki atau berpindah melewati daftar tab; close hanya setelah pointer benar-benar meninggalkan panel.
3. Mempertahankan pin, tab aktif berlabel, native morph, Media visualizer, dan posisi monitor.

## 2. Pelacak Progres per Fase

| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| A | Host mengendalikan hover dan debounce leave | `bloom-frontend` + `bloom-rust` | `DONE` | `c70ef6e` | Leave menunggu 140 ms; pointer di current atau target-open rect menjaga panel tetap terbuka. 39 tes lulus. |
| B | Surface idle kecil bergaya Alt+Tab | `bloom-frontend` + `bloom-rust` | `PASS` | `pending` | Idle target 280×56, sudut 14 px, panel Alt+Tab-style; expanded 460×220, Calendar 460×560. |
| C | QA independen | `bloom-qa` | `TODO` | `-` | Tambahkan reproducer dan checklist smoke Windows. |
| D | Docs/finalisasi | `bloom-docs` | `TODO` | `-` | Pertahankan perubahan docs lain yang sudah ada. |

## 3. Log Progres & Debugging

### 2026-12-17 — Fase 1 — Eksplorasi

- **File:** `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs`, referensi `ui/panels/alttab.slint`.
- **RCA awal:** `hover-changed(false)` langsung memulai tween balik sementara timer native mengubah size/position tiap 16 ms. Perubahan hit testing saat pointer berpindah ke daftar tab bisa membalik morph berulang.
- **Verifikasi:** CodeGraph sebelum pencarian teks; pre-read inventory, roadmap, work log, dan module Notch selesai. Tidak ada file kode diubah.

### 2026-12-17 — Fase A — Stabilkan hover leave

- **File:** `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs`.
- **Perubahan:** hover state kini dikelola Rust. Leave menunggu 140 ms dan membatalkan close bila pointer berada dalam union rect native saat ini dan target panel terbuka; arah morph tidak berubah saat pointer melintasi deretan tab.
- **Verifikasi:** `cargo check --locked -p ethra-app`, 39 tes, Clippy, dan `git diff --check` PASS. Clippy masih melaporkan dua warning lama pada `audio.rs` dan `weather.rs`.

### 2026-12-17 — Fase B — Panel idle Alt+Tab-style

- **File:** `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs`.
- **Perubahan:** idle native/Slint berukuran 280×56 dengan sudut 14 px, full-height surface, dan kontrol plus bersudut; ukuran panel hover/pin serta posisi edge tetap.
- **Verifikasi:** `cargo check --locked -p ethra-app`, 39 tes, Clippy, dan `git diff --check` PASS. Clippy hanya memberi dua warning lama pada `audio.rs` dan `weather.rs`.

## 4. Ringkasan File Final

- Diisi setelah QA dan checkpoint fase #016.
