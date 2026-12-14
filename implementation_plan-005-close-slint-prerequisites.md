---
UserFacing: true
RequestFeedback: false
Summary: Tutup pekerjaan prasyarat Slint #003 dengan menyelesaikan Settings Slint, integrasi Overlay produksi, QA, dan dokumentasi sebelum notch dimulai.
---

# Plan #005 — Menuntaskan Prasyarat Slint #003

## 1. Identitas Plan

- **Tanggal Plan:** `2026-12-14`
- **Urutan Plan:** `#005`
- **Modul/Surface:** `slint-migration`
- **Mode & Tier:** `REFACTOR` | `FULL`
- **Work Doc:** `docs/2026-12-14-005-slint-prerequisites-close.md`
- **Base commit:** `2783393`
- **Authorization:** User meminta pekerjaan #003 dilanjutkan sampai selesai.
- **Status Aktual:** `PENDING_MANUAL` — software gates dan dokumentasi selesai; smoke Windows masih dibutuhkan sebelum #003 ditutup atau #002 dimulai.

## 2. Tujuan

Tutup sisa gerbang prasyarat migrasi Slint #003. Pertahankan aplikasi Tauri sebagai jalur produksi selama pekerjaan side-by-side. Jangan mulai migrasi Notch #002 dan jangan menghapus jalur React/Tauri.

Kondisi saat plan dibuat: Fase B/C PoC dan kontrak dasar sudah selesai; port domain backend hingga D17 dicatat selesai di work log terbaru, tetapi work doc #003 tertinggal. Design system Settings (E), jendela/bridge Settings (F), Overlay produksi/native integration (G), serta QA/finalisasi (H) belum ditutup. Rebaseline menemukan gap tema penuh dan lifecycle sidecar; keduanya kemudian diperbaiki dan diverifikasi.

## 3. Batas dan Invarian

1. Pertahankan crate `ethra-*`, key `bloom-*`, nilai settings string, dan `%APPDATA%/bloom/settings.json`.
2. Tauri/React tetap aktif. Tidak ada cutover atau penghapusan legacy.
3. Jaga taskbar/AppBar cleanup dan lifecycle sidecar; pengujian yang berpotensi menyembunyikan taskbar memakai `BLOOM_DEV_KEEP_TASKBAR=1`.
4. Setiap subfase implementasi membatasi cakupan 1–4 file, punya gate, dan mendapat checkpoint commit terpisah.
5. Smoke perangkat keras/desktop yang tidak bisa dijalankan di lingkungan ini dicatat sebagai pending; jangan menyatakan gate manual lulus tanpa bukti.

## 4. Urutan Fase

| Fase | Langkah bernomor dan hasil | Batas file / gate | Checkpoint |
|---|---|---|---|
| **A — Rebaseline #003** | 1. Cocokkan work doc #003, work log, inventory, roadmap dan tree aktual. 2. Audit call graph Settings/Overlay/host dan shutdown. 3. Tandai subfase D12–D17 yang telah lulus; daftar hanya blocker nyata. | Docs/konfigurasi inventaris maksimal 4 file per subfase; `codegraph`, pemeriksaan workspace, `git diff --check`. | `DONE`: `4dd5707`, `6e8a56c` |
| **B — Settings foundation** | 1. Audit key dan kontrol Settings. 2. Lengkapi theme/token dan komponen Slint dasar. 3. Implementasikan tab Settings dalam subfase kecil. | Setiap subfase 1–4 file UI; compile `ethra-app` dan tes model yang relevan. Key dan default sama dengan `SETTINGS.md`. | `DONE`: `e612b88`, `0428eb3`, `bdf4ac3` |
| **C — Settings host bridge** | 1. Hubungkan baca/tulis/external reload ke settings file kanonis. 2. Hubungkan operasi Settings yang dibutuhkan tanpa meluncurkan host ganda. 3. Terapkan mode dark/light/custom/adaptive, text/accent, opacity, saturation/brightness, dan scale. 4. Verifikasi close/hide, reset, import/export, autostart/About. | Tiap subfase 1–4 file Rust/UI; workspace check/test dan audit settings. Tidak menambah key tanpa kebutuhan terdokumentasi. | `DONE`: `a76b7c7`, `161adfd`, `e336f9c`, `6844389`, `0cf0e18`, `a1a1d5b`, `324c14f`, `8f2bab3`, `f7e93d8`, `a71f72a`, `c77c6ea` |
| **D — Overlay produksi** | 1. Reconcile fitur overlay lama dengan panel Slint. 2. Pastikan OSD, mixer/RGBA/click-through, Alt+Tab/thumbnail dan native hook integration tetap tersedia. 3. Hentikan dan tunggu sidecar pada semua jalur Quit/Restart/close/exit. | Tiap subfase 1–4 file. Workspace/Tauri check/Clippy/test; audit callers dan safety taskbar/AppBar. | Software `DONE`: `37f6b87`, `9876b97` |
| **E — QA prasyarat** | 1. Jalankan gate software independen untuk workspace dan Tauri. 2. Audit contracts/settings/callers/lifecycle. 3. Buat checklist smoke Windows dan catat hasil yang benar-benar tersedia. | QA tanpa edit; software PASS. Manual smoke tetap gate pending karena desktop Windows tidak tersedia untuk inspeksi aman. | Software `PASS`: workspace 125 tes; Tauri 37 lulus/1 ignored; check/Clippy/tests/diff-check |
| **F — Docs & penutupan #003** | 1. Sinkronkan inventory/roadmap, work doc #003 dan module docs. 2. Tandai #003/#005 `PENDING_MANUAL`; jangan klaim smoke lulus. 3. Jangan menyatakan #002 runnable sampai checklist manual dan kriteria Notch sendiri terpenuhi. | Docs maksimal 4 file per subfase; `git diff --check`, status inventory konsisten. | `DONE` (docs): F1 `17e62ff`, F2 `7d1f8f8`, F3 checkpoint Orchestrator |

## 5. Exit Criteria #003

1. `ethra-app` mempunyai Settings Slint dan bridge dengan parity data terhadap key/default yang tercatat.
2. Overlay Slint terhubung ke host/runtime yang ditetapkan, dengan feature yang discope di #003 dan cleanup hook/window yang aman.
3. Side-by-side Tauri tetap berfungsi; tidak ada command/event/key legacy yang terputus.
4. Workspace check, Clippy, tests, audit kontrak/callers, dan diff-check PASS.
5. Daftar manual Windows 11 jelas statusnya; dokumen tidak mengklaim smoke yang belum dilakukan.
6. Work doc #003, inventory, roadmap, module docs, dan work log mencerminkan kondisi aktual.

## 6. Verifikasi

- Rust workspace: `cargo check --locked`, `cargo clippy --locked --workspace --all-targets`, `cargo test --locked --workspace`.
- Tauri compatibility: `cargo check --locked`, `cargo clippy --locked --all-targets`, `cargo test --locked` dari `src-tauri/`.
- Caller/contract audit melalui CodeGraph dan review settings/events/lifecycle.
- `git diff --check` setiap checkpoint.
- Manual Windows: semua checklist Settings/Overlay/shutdown dari #003; laporkan pending bila tidak tersedia.

## 7. Hasil Aktual dan Langkah Berikut

Software implementation dan QA #005 selesai; parity Settings theme ditutup pada C7 (`c77c6ea`), shutdown Overlay sidecar ditutup pada D4 (`9876b97`), dan QA independen software PASS. Dokumentasi F1/F2 disimpan pada `17e62ff` dan `7d1f8f8`; F3 menutup work log/plan/work doc setelah orchestrator commit.

Status akhir #003 dan #005 adalah `PENDING_MANUAL`. Tidak ada bukti visual/runtime smoke Settings/Overlay atau manual domain Windows pada turn ini, jadi #003 belum closed dan Notch #002 belum runnable.

Langkah berikutnya, dalam urutan:

1. Pada desktop Windows yang tersedia, jalankan checklist smoke pada work doc #003: Settings enam tab, theme light/dark/custom/adaptive, native import/export/autostart/tray; Overlay OSD/mixer/RGBA/Alt+Tab/click-through; lalu domain tray/taskbar/AppBar, Dock Extras, audio/brightness/thumbnail, Wi-Fi/Bluetooth dan Shelf/OLE yang diwajibkan di bagian manual D.
2. Catat hasil per-item dan bukti aktual di work doc #003; bila ada temuan, buat/remediasi pada plan baru dengan tanggal dan nomor urut.
3. Hanya setelah manual smoke #003 dan kriteria migrasi Notch sendiri terpenuhi, ubah status #003 dan nilai kelayakan #002.
