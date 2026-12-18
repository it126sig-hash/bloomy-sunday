# #021 (2026-12-18) — Log Progres & Debugging: Perbaikan Parity Notch Ethra (Slint) dengan Bloom

- **Urutan Plan:** `#021`
- **Tanggal Mulai:** 2026-12-18
- **Base Commit:** `08a22f7`
- **Modul / Surface Terkait:** `notch` (`ethra-app` + `ethra-win32` + `ui/`)
- **Mode Tugas:** `BUGFIX + UI_POLISH`
- **Status Keseluruhan:** `IN_PROGRESS`

## 1. Tujuan & Keputusan yang Disetujui User
1. Menyamakan visual, animasi morph, scroll tab, Windows Notifications, Control panel, dan Shelf Notch versi Ethra (`crates/ethra-app/src/notch.rs` + `ui/`) dengan Notch versi Bloom (`CaelestiaTopPanel`).
2. Morph close → expand memakai 1 panggilan atomik `SetWindowPos` + shape kontinu + concave ears di Slint untuk menghindari 2-call jitter tanpa mengganggu `IDropTarget` Shelf.
3. Expanded panel: `460×220` untuk Notifications, Control, Media, Shelf (sesuai Bloom), dan `460×260` compact 2-kolom untuk Calendar.
4. Windows Notifications: auto-request saat `not_requested`, pelepasan sementara `WS_EX_NOACTIVATE` saat prompt `Allow`, polling fallback 3 detik, tombol `Action Center`, dan fallback `ms-settings:notifications`.

## 2. Pelacak Progres per Fase
| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| **Fase A** | Visual shell, concave ears, pill tabs, pin/close & morph | `bloom-frontend` + `bloom-rust` | `DONE` | `pending-hash` | SVG icons, `EthraTheme` sync, `notch.slint`, `notch.rs` |
| **Fase B** | Scroll pindah tab global & Control panel | `bloom-rust` + `bloom-frontend` | `IN_PROGRESS` | `-` | `system_metrics.rs`, `control_panel.slint`, `notch.slint`, `notch.rs` |
| **Fase C** | Windows notifications capture & panel parity | `bloom-rust` + `bloom-frontend` | `TODO` | `-` | `notifications.rs`, `notification_panel.slint`, `notch.rs` |
| **Fase D** | Shelf drag-in/out, native clipboard & grid UI | `bloom-rust` + `bloom-frontend` | `TODO` | `-` | `shelf.rs`, `shelf_panel.slint`, `notch.rs` |
| **Fase E** | Media vinyl 2-kolom & Calendar compact polish | `bloom-frontend` + `bloom-rust` | `TODO` | `-` | `media_widget.slint`, `calendar_panel.slint`, `notch.rs` |
| **Fase 3** | QA independen (`bloom-qa`) | `bloom-qa` | `TODO` | `-` | - |
| **Fase 4** | Docs (`bloom-docs`) | `bloom-docs` | `TODO` | `-` | - |

## 3. Log Progres & Debugging

### [2026-12-18] Fase A — Visual shell, concave ears, pill tabs, pin/close & morph (`bloom-frontend` + `bloom-rust`)
- **File:** `ui/assets/icons/*.svg` (23 SVG), `ui/theme/tokens.slint`, `ui/windows/notch.slint`, `crates/ethra-app/src/settings.rs`, `crates/ethra-app/src/notch.rs`.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (43 passed), `git diff --check` PASS. Atomic `SetWindowPos` di `morph_timer` + unified concave-ear `Path` terpasang. | **Commit:** `Fase A checkpoint`

## 4. Ringkasan File Final
- *(diisi `bloom-docs` di Fase 4, sinkron dengan `git diff --name-only 08a22f7..HEAD` + `git status --short`)*
