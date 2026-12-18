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
| B | Kontur dan header Slint idle | DONE | checkpoint Fase B | `notch.slint`, body 30 px dalam window 254×44 |
| C | QA independen | TODO | - | Check, Clippy, test, caller audit |
| D | Smoke visual Windows | TODO | - | Screenshot referensi dan interaksi |
| E | Dokumentasi akhir | TODO | - | Work log dan modul Notch |

## 3. Log progres dan debugging

### 2026-12-18 — Fase A: geometri native idle

- **File:** `crates/ethra-app/src/notch.rs`.
- **Perubahan:** target idle dan assertion tes berubah dari 280×56 menjadi 254×44; target panel terbuka tetap.
- **Verifikasi:** `cargo check --locked -p ethra-app`, Clippy seluruh target, 41 tes `ethra-app`, dan `git diff --check` PASS. Dua warning Clippy lama di `audio.rs` dan `weather.rs`. **Commit:** `f7bcfeb`.

### 2026-12-18 — Fase B: kontur dan header idle Slint

- **File:** `ui/windows/notch.slint`.
- **Perubahan:** preferred idle 254×44; body hitam 30 px dengan kontur menyempit, bayangan, indikator magenta kiri, tanggal tebal, dan badge angka unread kanan.
- **Verifikasi:** `cargo check --locked -p ethra-app` dan `git diff --check` PASS; verifikasi morph dan bayangan menunggu smoke visual.

## 4. Ringkasan file final

Diisi setelah verifikasi.
