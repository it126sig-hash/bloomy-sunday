# #024 (2026-12-18) — Log Progres & Debugging: Perbaikan Shelf Drag-In & Auto-Hide Overlap + Trigger Bar Notch

- **Urutan Plan:** `#024`
- **Tanggal Mulai:** 2026-12-18
- **Base Commit:** `a089dc5`
- **Modul / Surface Terkait:** `notch` (`ethra-app` + `ethra-win32` + `ui/`)
- **Mode Tugas:** `FEATURE + BUGFIX`
- **Status Keseluruhan:** `IN_PROGRESS`

## 1. Tujuan & Keputusan yang Disetujui User
1. Memperbaiki drag-in Shelf agar langsung bereaksi saat file di-drag ke Notch (`OleInitialize(None)` di awal `main()` + re-register `replace_notch_drop_target` setelah Slint/WGPU event loop aktif).
2. Menambahkan perilaku auto-hide ketika ada jendela lain menimpa/maximized di monitor Notch (mengikuti `bloom-notch-mode`: `"smart"` default, `"peek"`, `"always"`).
3. Menampilkan bar indikator trigger (`120×4 px` -> `6 px` saat hover di area trigger `160×14 px`) saat Notch hide.

## 2. Pelacak Progres per Fase
| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| **Fase A** | Fix Shelf OLE Drag-In (`OleInitialize` + post-loop `replace_notch_drop_target`) | `bloom-rust` | `DONE` | `pending-hash` | `main.rs`, `shelf.rs`, `notch.rs` |
| **Fase B** | Auto-Hide Overlap Detector & Trigger Indicator Bar UI + Bridge | `bloom-frontend` + `bloom-rust` | `IN_PROGRESS` | `-` | `notch.slint`, `notch.rs` |
| **Fase 3** | QA independen (`bloom-qa`) | `bloom-qa` | `TODO` | `-` | - |
| **Fase 4** | Docs (`bloom-docs`) | `bloom-docs` | `TODO` | `-` | - |

## 3. Log Progres & Debugging

### [2026-12-18] Fase A — Fix Shelf OLE Drag-In (`bloom-rust`)
- **File:** `crates/ethra-app/src/main.rs`, `crates/ethra-win32/src/shelf.rs`, `crates/ethra-app/src/notch.rs`.
- **Verifikasi:** `cargo check/clippy/test --workspace --locked` (47 app / 58 core / 2 overlay / 72 win32), `git diff --check` PASS. `OleInitialize(None)` di awal `main()` dan re-register `replace_notch_drop_target` di `startup_position_timer` 100ms terpasang. | **Commit:** `Fase A checkpoint`

## 4. Ringkasan File Final
- *(diisi `bloom-docs` di Fase 4, sinkron dengan `git diff --name-only a089dc5..HEAD` + `git status --short`)*
