# #017 (2026-12-18) — Log Progres & Debugging: Notch interaction, media, and calendar

- **Urutan Plan:** `#017`
- **Tanggal Mulai:** `2026-12-18`
- **Base Commit:** `e5d659d`
- **Modul / Surface Terkait:** `notch` / Slint `ethra-app --notch`
- **Mode Tugas:** `BUGFIX + UI_POLISH`
- **Status Keseluruhan:** `COMPLETED` untuk implementasi dan QA software; verifikasi interaksi visual manual Windows masih sebagian tertunda.

## 1. Tujuan & Keputusan yang Disetujui User

1. Bentuk sisi Notch yang menempel ke tepi layar melengkung keluar; shell idle tidak menampilkan ikon tab, tetapi menampilkan status notifikasi, media aktif, dan Shelf berisi.
2. Tab lebih rapat; media menyediakan kontrol playback dan pemilih sesi yang bisa digulir saat ada beberapa sumber.
3. Calendar lebih pendek dan memakai dua kolom: grid bulan serta agenda/tanggal merah dan TODO pada tanggal terpilih.
4. Hover-only menutup saat pointer keluar. Klik pada shell membuka state fokus yang bertahan melewati pointer leave sampai klik luar atau tombol tutup.
5. Sinkronkan reveal konten dengan morph native agar Calendar tidak mendahului container dan transisi lebih mulus.

## 2. Pelacak Progres per Fase

| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| A | Interaksi hover/fokus dan klik luar | bloom-rust + bloom-frontend | `DONE` | `585cc85` | `GetAsyncKeyState` pada timer Notch mendeteksi klik luar tanpa mengonsumsi klik; klik shell/tab mengunci fokus. |
| B | Shell idle, status, kontur dan jarak tab | bloom-frontend + bloom-rust | `DONE` | `4e87515` | Snapshot media idle berjalan tiap 3 detik agar indikator playback aktual; tab/ikon disembunyikan sepenuhnya saat idle. |
| C | Kontrol media dan selector sesi scroll | bloom-frontend + bloom-rust | `DONE` | `204caad` | 460×360; selector sesi horizontal-scroll; kontrol playback/seek/visualizer muat bersama. |
| D | Calendar ringkas dua kolom | bloom-frontend + bloom-rust | `DONE` | `5542353` | Window 560×400, grid 21 px di kiri dan holiday/TODO agenda scroll di kanan. |
| E | Sinkronisasi dan kelancaran morph native/UI | bloom-rust + bloom-frontend | `DONE` | `1a473c2` | Native timer satu-satunya penggerak geometri; panel fade/visibility berbagi smoothstep 220 ms. |
| F1 | QA independen | bloom-qa | `DONE` | `1dca8a2` | Check, Clippy, tes, audit kontrak, dan diff-check PASS; smoke visual terbatas dan item manual tercatat pending. |
| F2 | Modul dan work docs | bloom-docs | `DONE` | `pending` | Finalisasi dokumentasi selesai; checkpoint docs dicatat oleh Orchestrator. |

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

### 2026-12-18 — Fase F1 — QA independen

- **Hasil:** `cargo check --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, 41/41 tes, CodeGraph caller/contract audit, dan `git diff --check e5d659d..HEAD` PASS. Clippy hanya melaporkan dua warning yang sudah ada: `crates/ethra-win32/src/audio.rs:143` dan `crates/ethra-app/src/weather.rs:169`.
- **Smoke visual:** `cargo run --locked -p ethra-app -- --notch` menampilkan panel Media dengan kontrol dan Calendar dua kolom 560×400; aplikasi dihentikan setelah smoke. Ini tidak memverifikasi seluruh interaksi pointer.
- **Batas manual:** hover-only leave, klik fokus lalu pointer leave, klik luar, indikator idle, kontur idle, dan pemilihan saat lebih dari satu sumber audio aktif belum diverifikasi. Checklist tersebut tetap pending untuk tes Windows manual.
- **Checkpoint remediasi EOF:** `1dca8a2`.

### 2026-12-18 — Fase F2 — Sinkronisasi dokumentasi

- Memperbarui kontrak dan ukuran Notch di `docs/modules/notch/MODULE.md`, serta mencatat hasil QA, batas smoke manual, status fase, dan perubahan #017 di work log.
- Tidak ada perubahan IPC, event, setting, dependency, window config, atau lifecycle/AppBar; `SETTINGS.md` dan code inventory tidak memerlukan pembaruan.
- **Verifikasi:** `git diff --check` untuk dokumen yang diubah PASS. Checkpoint dokumentasi menunggu Orchestrator.

## 4. Ringkasan File Final

- Base commit: `e5d659d`. Perubahan implementasi ter-commit pada fase A–E; QA EOF fix `1dca8a2`. `git diff --name-only e5d659d..HEAD`: `crates/ethra-app/src/notch.rs`, `docs/2026-12-18-017-notch-interaction-media-calendar-plan.md`, `docs/2026-12-18-017-notch-interaction-media-calendar.md`, `ui/panels/calendar_panel.slint`, `ui/panels/media_widget.slint`, `ui/windows/notch.slint`.
- Dokumen modul dan work log diperbarui pada F2 dan menunggu checkpoint dokumentasi. Status software selesai; smoke visual terbatas PASS, sedangkan seluruh item pada checklist manual di atas tetap pending.
