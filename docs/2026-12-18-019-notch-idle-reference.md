# #019 (2026-12-18) — log progres dan debugging: tampilan notch idle

- **Urutan plan:** `#019`
- **Tanggal mulai:** 2026-12-18
- **Base commit:** `e83bcdc`
- **Modul/surface:** notch Slint mandiri
- **Mode tugas:** BUGFIX + UI_POLISH
- **Status keseluruhan:** IN_PROGRESS
- **Rencana:** [bugfix_plan.md](../bugfix_plan.md)

## 1. Tujuan dan keputusan

1. Gunakan gambar 2 dari permintaan pengguna sebagai acuan untuk badan notch idle, urutan indikator, tipografi, badge unread dan bayangan.
2. Pertahankan perilaku panel terbuka, morph, posisi monitor dan sumber data yang sudah ada.
3. Perubahan lain yang sudah ada di working tree bukan bagian tugas #019.

## 2. Pelacak progres per fase

| Fase | Lingkup | Status | Checkpoint | Catatan |
|---|---|---|---|---|
| A | Geometri native idle dan tes | DONE | `f7bcfeb` | `notch.rs`, target 254×44 |
| B | Kontur dan header Slint idle | DONE | `d509833` | `notch.slint`, body 30 px dalam window 254×44 |
| C | QA independen | PASS | - | Check, Clippy, 41 tes, caller audit; PASS ulang setelah 3B |
| D | Smoke visual Windows | IN_PROGRESS | - | Idle dan klik luar terlihat; transisi perlu remediasi |
| E | Dokumentasi akhir | TODO | - | Work log dan modul Notch |

## 3. Log progres dan debugging

### 2026-12-18 — Fase A: geometri native idle

- **File:** `crates/ethra-app/src/notch.rs`.
- **Perubahan:** target idle dan assertion tes berubah dari 280×56 menjadi 254×44; target panel terbuka tetap.
- **Verifikasi:** `cargo check --locked -p ethra-app`, Clippy seluruh target, 41 tes `ethra-app`, dan `git diff --check` PASS. Dua warning Clippy lama di `audio.rs` dan `weather.rs`. **Commit:** `f7bcfeb`.

### 2026-12-18 — Fase B: kontur dan header idle Slint

- **File:** `ui/windows/notch.slint`.
- **Perubahan:** preferred idle 254×44; body hitam 30 px dengan kontur menyempit, bayangan, indikator magenta kiri, tanggal tebal, dan badge angka unread kanan.
- **Verifikasi:** `cargo check --locked -p ethra-app` dan `git diff --check` PASS; verifikasi morph dan bayangan menunggu smoke visual. **Commit:** `d509833`.

### 2026-12-18 — Fase C/D: QA awal dan smoke Windows

- **QA software:** `cargo check`, Clippy, 41/41 tes `ethra-app`, audit caller CodeGraph, dan diff-check PASS; dua warning Clippy lama tetap.
- **Smoke:** `ethra-app --notch` berjalan dengan fixture APPDATA terisolasi; tampilan idle menjadi ringkas dan klik luar mengembalikannya dari panel terbuka. Badge berisi dan DPI lain belum diuji.
- **Temuan:** path/header idle dan terbuka dipilih langsung oleh state hover, sementara ukuran native bermorph 220 ms. Fase 3B akan menyelaraskan fade kontur dengan progres morph sebelum QA ulang.

### 2026-12-18 — Fase 3B: sinkronkan transisi kontur

- **File:** `ui/windows/notch.slint`.
- **Perubahan:** kontur, bayangan, dan header idle memudar sesuai `panel-content-opacity`; kontur/header panel terbuka muncul dengan progres yang sama. Lebar idle tetap 254 px dan terpusat saat window membesar.
- **QA ulang:** `cargo check`, Clippy, 41/41 tes `ethra-app`, dan diff-check PASS; hanya dua warning Clippy lama. **Commit:** `6790b2e`. Smoke visual ulang masih diperlukan.

### 2026-12-18 — Fase 3B lanjutan: pisahkan progres shell dari opacity konten

- **File:** `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint`.
- **Temuan dan perbaikan:** opacity konten diulang dari nol saat berganti tab terbuka; progres kontur kini memakai properti sendiri, diinterpolasi timer native dari nilai saat ini ke 0/1 sehingga tab terbuka tetap memakai shell terbuka.
- **Verifikasi:** QA independen PASS: check, Clippy, 41/41 tes, diff-check dan audit caller; hanya dua warning Clippy lama. Smoke build terbaru menunggu.

## 4. Ringkasan file final

Diisi setelah verifikasi.
