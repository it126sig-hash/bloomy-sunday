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
| B | Shell idle, status, kontur dan jarak tab | bloom-frontend + bloom-rust | `DONE` | `486164e` | Snapshot media idle berjalan tiap 3 detik agar indikator playback aktual; tab/ikon disembunyikan sepenuhnya saat idle. |
| C | Kontrol media dan selector sesi scroll | bloom-frontend + bloom-rust | `DONE` | `4c9352d` | 460×360; selector sesi horizontal-scroll; kontrol playback/seek/visualizer muat bersama. |
| D | Calendar ringkas dua kolom | bloom-frontend + bloom-rust | `DONE` | `8c71be5` | Window 560×400, grid 21 px di kiri dan holiday/TODO agenda scroll di kanan. |
| E | Sinkronisasi dan kelancaran morph native/UI | bloom-rust + bloom-frontend | `DONE` | `7064ceb` | Native timer satu-satunya penggerak geometri; panel fade/visibility berbagi smoothstep 220 ms. |
| F1 | QA independen | bloom-qa | `IN_PROGRESS` | `-` | Build/check/Clippy/tes PASS; diff-check pertama menemukan blank line EOF pada plan dan work doc. |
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

### 2026-12-18 — Fase B — Shell idle dan status (`bloom-frontend` + `bloom-rust`)

- **File:** `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs`.
- Bahu shell atas melebar ke luar; tab tersembunyi penuh saat idle; bell unread memakai dot merah; media memakai pulse bars saat playing; Shelf hanya muncul jika terisi. Idle media state diperbarui tiap 3 detik tanpa mengubah IPC/event/settings.
- **Verifikasi:** `cargo check --locked -p ethra-app`, 40 tes, Clippy, `git diff --check` PASS; dua warning pre-existing di `audio.rs` dan `weather.rs`. **Commit:** `486164e`.

### 2026-12-18 — Fase C — Kontrol dan sumber media (`bloom-frontend` + `bloom-rust`)

- **File:** `ui/panels/media_widget.slint`, `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs`.
- Panel Media 460×360 memuat album art, horizontal-scroll source selector, seek, previous/play-pause/next, dan visualizer tanpa mengubah kontrak backend sesi terpilih.
- **Verifikasi:** `cargo check --locked -p ethra-app`, 40 tes, Clippy, `git diff --check` PASS; dua warning pre-existing di `audio.rs` dan `weather.rs`. Uji multi-session manual masih tertunda. **Commit:** `4c9352d`.

### 2026-12-18 — Fase D — Kalender ringkas dan agenda (`bloom-frontend` + `bloom-rust`)

- **File:** `ui/panels/calendar_panel.slint`, `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs`.
- Calendar window diperkecil menjadi 560×400; grid 21 px ditata di kolom kiri, tanggal merah dan TODO selected-date di kolom agenda kanan dengan scroll list.
- **Verifikasi:** `cargo check --locked -p ethra-app`, 40 tes, Clippy, `git diff --check` PASS; dua warning pre-existing di `audio.rs` dan `weather.rs`. Morph reveal masih untuk Fase E; visual smoke Windows pending. **Commit:** `8c71be5`.

### 2026-12-18 — Fase E — Sinkronkan morph native dan panel (`bloom-rust` + `bloom-frontend`)

- **File:** `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint`.
- Timer native menjadi satu-satunya penggerak resize; easing berubah ke smoothstep 220 ms dan panel tetap terpasang saat fade-out lalu disembunyikan saat idle. Content fade mengikuti nilai progres transisi yang sama.
- **Verifikasi:** `cargo check --locked -p ethra-app`, 41 tes, Clippy, `git diff --check` PASS; dua warning pre-existing di `audio.rs` dan `weather.rs`. Format-check workspace masih gagal karena drift pre-existing luas; file tidak diformat massal. Animasi Windows manual pending. **Commit:** `1a473c2`.

### 2026-12-18 — QA awal — Remediasi Fase 3B

- **Temuan:** check, Clippy, 41 tes, dan caller/contract audit PASS. `git diff --check e5d659d..HEAD` FAIL hanya karena blank line ekstra di EOF plan dan work doc.
- **RCA/perbaikan:** trailing newlines dua file plan/work doc akan dinormalisasi; tidak ada kegagalan kode, kontrak, atau perubahan lifecycle.

## 4. Ringkasan File Final

- Belum diisi sampai QA dan finalisasi docs. Base commit: `e5d659d`.
