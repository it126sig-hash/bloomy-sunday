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

## 2. Tujuan

Tutup sisa gerbang prasyarat migrasi Slint #003. Pertahankan aplikasi Tauri sebagai jalur produksi selama pekerjaan side-by-side. Jangan mulai migrasi Notch #002 dan jangan menghapus jalur React/Tauri.

Kondisi yang diketahui dari inventory/work log: Fase B/C PoC dan kontrak dasar sudah selesai; port domain backend hingga D17 dicatat selesai di work log terbaru, tetapi work doc #003 tertinggal. Design system Settings (E), jendela/bridge Settings (F), Overlay produksi/native integration (G), serta QA/finalisasi (H) belum ditutup. Sebelum coding, rekonsiliasi status D dan identifikasi gap aktual agar tidak mengulang pekerjaan.

## 3. Batas dan Invarian

1. Pertahankan crate `ethra-*`, key `bloom-*`, nilai settings string, dan `%APPDATA%/bloom/settings.json`.
2. Tauri/React tetap aktif. Tidak ada cutover atau penghapusan legacy.
3. Jaga taskbar/AppBar cleanup dan lifecycle sidecar; pengujian yang berpotensi menyembunyikan taskbar memakai `BLOOM_DEV_KEEP_TASKBAR=1`.
4. Setiap subfase implementasi membatasi cakupan 1–4 file, punya gate, dan mendapat checkpoint commit terpisah.
5. Smoke perangkat keras/desktop yang tidak bisa dijalankan di lingkungan ini dicatat sebagai pending; jangan menyatakan gate manual lulus tanpa bukti.

## 4. Urutan Fase

| Fase | Langkah bernomor dan hasil | Batas file / gate | Checkpoint |
|---|---|---|---|
| **A — Rebaseline #003** | 1. Cocokkan work doc #003, work log, inventory, roadmap dan tree aktual. 2. Audit call graph Settings/Overlay/host dan shutdown. 3. Tandai subfase D12–D17 yang telah lulus; daftar hanya blocker nyata. | Docs/konfigurasi inventaris maksimal 4 file per subfase; `codegraph`, pemeriksaan workspace, `git diff --check`. | `docs(slint-migration): [Fase A] rebaseline prasyarat` |
| **B — Settings foundation** | 1. Audit 87 key dan kontrol React yang dipakai. 2. Lengkapi theme/token dan komponen Slint dasar. 3. Implementasikan tab Settings dalam subfase kecil. | Setiap subfase 1–4 file UI; compile `ethra-app` dan tes model yang relevan. Key dan default sama dengan `SETTINGS.md`. | `feat(settings): [Fase Bn] ...` |
| **C — Settings host bridge** | 1. Hubungkan baca/tulis/external reload ke `RawSettings` dan file kanonis. 2. Hubungkan operasi Settings yang dibutuhkan tanpa meluncurkan host ganda. 3. Verifikasi close/hide, reset, import/export, autostart/update hanya sesuai API yang sudah tersedia. | Tiap subfase 1–4 file Rust/UI; workspace check/test dan audit settings. Tidak menambah key tanpa kebutuhan terdokumentasi. | `feat(settings): [Fase Cn] ...` |
| **D — Overlay produksi** | 1. Reconcile fitur overlay lama dengan panel Slint. 2. Lengkapi OSD, mixer/RGBA/click-through, Alt+Tab/thumbnail dan native hook integration dalam subfase terisolasi. 3. Pastikan pemilik host, sidecar, hook dan HWND memiliki shutdown/cleanup tunggal. | Tiap subfase 1–4 file. Workspace check/Clippy/test; audit callers dan safety taskbar/AppBar. | `feat(overlay): [Fase Dn] ...` |
| **E — QA prasyarat** | 1. Jalankan gate software independen untuk workspace dan Tauri. 2. Audit contracts/settings/callers/lifecycle. 3. Buat checklist smoke Windows dan catat hasil yang benar-benar tersedia. | QA tanpa edit; PASS software diperlukan. Smoke manual wajib jika tersedia; limitation dicatat eksplisit. | `test(slint-migration): [Fase E] ...` |
| **F — Docs & penutupan #003** | 1. Sinkronkan inventory/roadmap, work doc #003 dan module docs. 2. Tutup #003 hanya jika seluruh exit criteria lulus; jika smoke manual masih wajib dan belum dijalankan, tandai gate tertahan dengan jelas. 3. Siapkan #002 sebagai runnable hanya bila seluruh kriteria notch terpenuhi. | Docs maksimal 4 file per subfase; `git diff --check`, status inventory konsisten. | `docs(slint-migration): [Fase F] finalisasi prasyarat` |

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
