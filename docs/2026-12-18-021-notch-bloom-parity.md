# #021 (2026-12-18) — Log Progres & Debugging: Perbaikan Parity Notch Ethra (Slint) dengan Bloom

- **Urutan Plan:** `#021`
- **Tanggal Mulai:** 2026-12-18
- **Base Commit:** `08a22f7`
- **Modul / Surface Terkait:** `notch` (`ethra-app` + `ethra-win32` + `ui/`)
- **Mode Tugas:** `BUGFIX + UI_POLISH`
- **Status Keseluruhan:** `COMPLETED`
- **Commit Terakhir:** `afa0f9b` (Fase 3B) + sinkronisasi dokumentasi Fase 4.

## 1. Tujuan & Keputusan yang Disetujui User
1. Menyamakan visual, animasi morph, scroll tab, Windows Notifications, Control panel, dan Shelf Notch versi Ethra (`crates/ethra-app/src/notch.rs` + `ui/`) dengan Notch versi Bloom (`CaelestiaTopPanel`).
2. Morph close → expand memakai 1 panggilan atomik `SetWindowPos` + shape kontinu + concave ears di Slint untuk menghindari 2-call jitter tanpa mengganggu `IDropTarget` Shelf.
3. Expanded panel: `460×220` untuk Notifications, Control, Media, Shelf (sesuai Bloom), dan `460×260` compact 2-kolom untuk Calendar.
4. Windows Notifications: auto-request saat `not_requested`, pelepasan sementara `WS_EX_NOACTIVATE` saat prompt `Allow`, polling fallback 3 detik, tombol `Action Center`, dan fallback `ms-settings:notifications`.

## 2. Pelacak Progres per Fase
| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| **Fase A** | Visual shell, concave ears, pill tabs, pin/close & morph | `bloom-frontend` + `bloom-rust` | `DONE` | `cfdc5a7` | SVG icons, `EthraTheme` sync, `notch.slint`, `notch.rs` |
| **Fase B** | Scroll pindah tab global & Control panel | `bloom-rust` + `bloom-frontend` | `DONE` | `2f86c58` | `system_metrics.rs`, `control_panel.slint`, `notch.slint`, `notch.rs` |
| **Fase C** | Windows notifications capture & panel parity | `bloom-rust` + `bloom-frontend` | `DONE` | `96af9d0` | `notifications.rs`, `notification_panel.slint`, `notch.slint`, `notch.rs` |
| **Fase D** | Shelf drag-in/out, native clipboard & grid UI | `bloom-rust` + `bloom-frontend` | `DONE` | `284590a` | `shelf.rs`, `shelf_panel.slint`, `notch.slint`, `notch.rs` |
| **Fase E** | Media vinyl 2-kolom & Calendar compact polish | `bloom-frontend` + `bloom-rust` | `DONE` | `c502b94` | `media_widget.slint`, `calendar_panel.slint`, `notch.slint`, `notch.rs` |
| **Fase 3** | QA independen (`bloom-qa`) | `bloom-qa` | `DONE` | `afa0f9b` | QA PASS (Fase 3B: shutdown media worker join) |
| **Fase 4** | Docs (`bloom-docs`) | `bloom-docs` | `DONE` | `-` | Work log, MODULE, code inventory, dan work doc final |

## 3. Log Progres & Debugging

### [2026-12-18] Fase A — Visual shell, concave ears, pill tabs, pin/close & morph (`bloom-frontend` + `bloom-rust`)
- **File:** `ui/assets/icons/*.svg` (23 SVG), `ui/theme/tokens.slint`, `ui/windows/notch.slint`, `crates/ethra-app/src/settings.rs`, `crates/ethra-app/src/notch.rs`.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app` (43 passed), `git diff --check` PASS. Atomic `SetWindowPos` di `morph_timer` + unified concave-ear `Path` terpasang. | **Commit:** `cfdc5a7`

### [2026-12-18] Fase B — Scroll pindah tab global & Control panel (`bloom-rust` + `bloom-frontend`)
- **File:** `Cargo.toml` (`Win32_System_Power`), `crates/ethra-win32/src/{lib.rs,system_metrics.rs}`, `ui/panels/control_panel.slint`, `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs`.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-win32 --all-targets`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-win32` (71 passed), `cargo test --locked -p ethra-app` (46 passed), `git diff --check` PASS. | **Commit:** `2f86c58`

### [2026-12-18] Fase C — Windows notifications capture & panel parity (`bloom-rust` + `bloom-frontend`)
- **File:** `crates/ethra-win32/src/notifications.rs`, `crates/ethra-app/src/notch.rs`, `ui/panels/notification_panel.slint`, `ui/windows/notch.slint`.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --locked -p ethra-win32 --all-targets`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --workspace --locked` (47 app / 58 core / 2 overlay / 71 win32), `git diff --check` PASS. | **Commit:** `96af9d0`

### [2026-12-18] Fase D — Shelf drag-in/out, native clipboard & grid UI (`bloom-rust` + `bloom-frontend`)
- **File:** `Cargo.toml` (`Win32_System_DataExchange`), `crates/ethra-win32/src/shelf.rs`, `crates/ethra-app/src/notch.rs`, `ui/panels/shelf_panel.slint`, `ui/windows/notch.slint`.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets`, `cargo test --workspace --locked` (`ethra-app` 47 passed, `ethra-win32` 72 passed), `git diff --check` PASS. | **Commit:** `284590a`

### [2026-12-18] Fase E — Media vinyl 2-kolom & Calendar compact polish (`bloom-frontend` + `bloom-rust`)
- **File:** `ui/panels/media_widget.slint`, `ui/panels/calendar_panel.slint`, `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs`.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets`, `cargo test --locked -p ethra-app` (47 passed), `git diff --check` PASS. | **Commit:** `c502b94`

## 4. Ringkasan File Final
- `Cargo.toml`
- `crates/ethra-app/src/notch.rs`
- `crates/ethra-app/src/settings.rs`
- `crates/ethra-win32/src/lib.rs`
- `crates/ethra-win32/src/notifications.rs`
- `crates/ethra-win32/src/shelf.rs`
- `crates/ethra-win32/src/system_metrics.rs`
- `docs/2026-12-18-021-notch-bloom-parity.md`
- `ui/assets/icons/*` (23 SVG file ikon)
- `ui/panels/calendar_panel.slint`
- `ui/panels/control_panel.slint`
- `ui/panels/media_widget.slint`
- `ui/panels/notification_panel.slint`
- `ui/panels/shelf_panel.slint`
- `ui/theme/tokens.slint`
- `ui/windows/notch.slint`
