# #017 (2026-12-18) — Log Progres & Debugging: Notch interaction, media, and calendar

- **Urutan Plan:** `#017`
- **Tanggal Mulai:** `2026-12-18`
- **Base Commit:** `e5d659d`
- **Modul / Surface Terkait:** `notch` / Slint `ethra-app --notch`
- **Mode Tugas:** `BUGFIX + UI_POLISH`
- **Status Keseluruhan:** `IN_PROGRESS`

## 1. Tujuan & Keputusan yang Disetujui User

1. Bentuk sisi Notch yang menempel ke tepi layar melengkung keluar; shell idle tidak menampilkan ikon tab, tetapi menampilkan status notifikasi, media aktif, dan Shelf berisi.
2. Tab lebih rapat; media menyediakan kontrol playback dan pemilih sesi yang bisa digulir saat ada beberapa sumber.
3. Calendar lebih pendek dan memakai dua kolom: grid bulan serta agenda/tanggal merah dan TODO pada tanggal terpilih.
4. Hover-only menutup saat pointer keluar. Klik pada shell membuka state fokus yang bertahan melewati pointer leave sampai klik luar atau tombol tutup.
5. Sinkronkan reveal konten dengan morph native agar Calendar tidak mendahului container dan transisi lebih mulus.

## 2. Pelacak Progres per Fase

| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| A | Interaksi hover/fokus dan klik luar | bloom-rust + bloom-frontend | `DONE` | `b79b597` | `GetAsyncKeyState` pada timer Notch mendeteksi klik luar tanpa mengonsumsi klik; klik shell/tab mengunci fokus. |
| B | Shell idle, status, kontur dan jarak tab | bloom-frontend | `TODO` | `-` | Terapkan pada Slint runtime. |
| C | Kontrol media dan selector sesi scroll | bloom-frontend + bloom-rust | `TODO` | `-` | Reuse daftar sumber dan commands backend yang sudah ada. |
| D | Calendar ringkas dua kolom | bloom-frontend + bloom-rust | `TODO` | `-` | Reuse holiday/TODO state yang tersedia. |
| E | Sinkronisasi dan kelancaran morph native/UI | bloom-rust + bloom-frontend | `TODO` | `-` | Tambah tes geometri/timing bila dapat diuji murni. |
| F1 | QA independen | bloom-qa | `TODO` | `-` | Manual pointer/audio smoke dicatat terpisah. |
| F2 | Modul dan work docs | bloom-docs | `TODO` | `-` | Jalankan hanya setelah QA PASS. |

## 3. Log Progres & Debugging

### 2026-12-18 — Fase 1 — Eksplorasi dan plan (`bloom-explorer`)

- **File:** `ui/windows/notch.slint`, `ui/panels/media_widget.slint`, `ui/panels/calendar_panel.slint`, `crates/ethra-app/src/notch.rs`, `crates/ethra-win32/src/media.rs`.
- **Temuan:** backend media sudah mengenumerasi dan memilih beberapa sesi. Shell belum memisahkan hover dari fokus klik; tidak ada click-outside behavior native. Kalender 460×560 mendahului morph karena konten Slint dan ukuran HWND berubah terpisah.
- **Verifikasi:** CodeGraph audit dan pemeriksaan panel selesai; user menyetujui asumsi plan. **Commit:** plan/work doc initialization pending.

### 2026-12-18 — Fase A — State interaksi (`bloom-rust` + `bloom-frontend`)

- **File:** `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint`.
- Klik shell/tab menetapkan state expanded/focused; hover-only tetap memakai grace period 140 ms. Klik luar memeriksa current/target bounds, melepas fokus, dan memulai collapse tanpa menangkap klik aplikasi di bawah.
- **Verifikasi:** `cargo check --locked -p ethra-app`, 39 tes, Clippy, dan `git diff --check` PASS; dua warning lama di `audio.rs` dan `weather.rs`. **Commit:** `b79b597`.

## 4. Ringkasan File Final

- Belum diisi sampai QA dan finalisasi docs. Base commit: `e5d659d`.

