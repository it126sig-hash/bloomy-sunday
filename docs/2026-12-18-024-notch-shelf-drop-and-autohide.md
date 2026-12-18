# #024 (2026-12-18) — Log Progres & Debugging: Perbaikan Shelf Drag-In & Auto-Hide Overlap + Trigger Bar Notch

- **Urutan Plan:** `#024`
- **Tanggal Mulai:** 2026-12-18
- **Base Commit:** `a089dc5`
- **Modul / Surface Terkait:** `notch` (`ethra-app` + `ethra-win32` + `ui/`)
- **Mode Tugas:** `FEATURE + BUGFIX`
- **Status Keseluruhan:** `COMPLETED`

## 1. Tujuan & Keputusan yang Disetujui User
1. Memperbaiki drag-in Shelf agar langsung bereaksi saat file di-drag ke Notch (`OleInitialize(None)` di awal `main()` + re-register `replace_notch_drop_target` setelah Slint/WGPU event loop aktif).
2. Menambahkan perilaku auto-hide ketika ada jendela lain menimpa/maximized di monitor Notch (mengikuti `bloom-notch-mode`: `"smart"` default, `"peek"`, `"always"`).
3. Menampilkan bar indikator trigger (`120×4 px` -> `6 px` saat hover di area trigger `160×14 px`) saat Notch hide.

## 2. Pelacak Progres per Fase
| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| **Fase A** | Fix Shelf OLE Drag-In (`OleInitialize` + post-loop `replace_notch_drop_target`) | `bloom-rust` | `DONE` | `e00e8f6` | `main.rs`, `shelf.rs`, `notch.rs` |
| **Fase B** | Auto-Hide Overlap Detector & Trigger Indicator Bar UI + Bridge | `bloom-frontend` + `bloom-rust` | `DONE` | `44fd7a9` | `notch.slint`, `notch.rs` |
| **Fase 3** | QA independen (`bloom-qa`) | `bloom-qa` | `PASS` | `44fd7a9` | QA check/clippy/test lulus |
| **Fase 4** | Docs (`bloom-docs`) | `bloom-docs` | `DONE` | `HEAD` | Work log, MODULE, code inventory & work doc tersinkron |

## 3. Log Progres & Debugging

### [2026-12-18] Fase A — Fix Shelf OLE Drag-In (`bloom-rust`)
- **File:** `crates/ethra-app/src/main.rs`, `crates/ethra-win32/src/shelf.rs`, `crates/ethra-app/src/notch.rs`.
- **Verifikasi:** `cargo check/clippy/test --workspace --locked`, `git diff --check` PASS. `OleInitialize(None)` di awal `main()` dan re-register `replace_notch_drop_target` di `startup_position_timer` 100ms terpasang. | **Commit:** `e00e8f6`

### [2026-12-18] Fase B — Auto-Hide Overlap & Trigger Bar UI + Bridge (`bloom-frontend` + `bloom-rust`)
- **File:** `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs`.
- **Verifikasi:** State `notch-hidden`, `notch-bottom`, bar indikator trigger `160×14 px` (`112->132px`, `4->6px` saat hover) di Slint, serta pengaturan `NotchVisibilityMode` (`smart`/`peek`/`always`), fungsi `is_notch_overlapped_by_other_window`, dan `visibility_timer` 250ms di Rust. QA `PASS`. | **Commit:** `44fd7a9`

### [2026-12-18] Fase 3 & 4 — QA & Finalisasi Dokumen (`bloom-qa` + `bloom-docs`)
- **Verifikasi QA:** `cargo check --workspace --locked`, `cargo clippy --locked --all-targets`, `cargo test --locked`, dan `git diff --check` seluruhnya lulus.
- **Verifikasi Dokumen:** Work log, modul notch MODULE.md, code inventory, dan work doc diperbarui. | **Commit:** `HEAD`

## 4. Ringkasan File Final
Berdasarkan `git diff --name-only a089dc5..HEAD`:
1. `crates/ethra-app/src/main.rs` — Inisialisasi OLE `OleInitialize(None)` saat startup aplikasi.
2. `crates/ethra-app/src/notch.rs` — Re-register drop target berkala 100ms, visibilitas auto-hide (`NotchVisibilityMode`), fungsi overlap detector (`is_notch_overlapped_by_other_window`), dan `visibility_timer` 250ms.
3. `crates/ethra-win32/src/shelf.rs` — Pengamanan child HWND dan drop target registrasi Shelf.
4. `ui/windows/notch.slint` — Properti `notch-hidden`, `notch-bottom`, serta bar indikator trigger `160×14 px` responsif hover.
5. `docs/2026-12-18-024-notch-shelf-drop-and-autohide.md` — Work doc final (`COMPLETED`).
