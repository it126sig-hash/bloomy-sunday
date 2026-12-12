# #003 (2026-12-12) — Log Progres & Debugging: Prasyarat Slint Sebelum Notch

- **Urutan Plan:** `#003`
- **Tanggal Mulai:** 2026-12-12
- **Base Commit:** `9611f44`
- **Modul / Surface Terkait:** `slint-migration`
- **Mode Tugas:** `REFACTOR`
- **Status Keseluruhan:** `IN_PROGRESS`

## 1. Tujuan & Keputusan yang Disetujui User

1. Menyelesaikan prasyarat Slint Fase 0–3 sebelum melanjutkan migrasi Notch #002.
2. Mempertahankan crate target `ethra-*`; menggunakan prefix `bloom-*` untuk key settings lama.
3. Menjaga aplikasi Tauri tetap berfungsi selama migrasi side-by-side; cutover penuh tetap pada Fase 7.
4. Menambahkan host Slint utama `ethra-app`; Overlay sidecar saat ini dipertahankan selama transisi.

## 2. Pelacak Progres per Fase

| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| **A1** | Selaraskan inventaris dan roadmap dengan crate/host aktual | Orchestrator | `DONE` | `1c543f7` | Dokumen memperbarui target crate dari `bloom-*` menjadi `ethra-*` dan mencatat state migrasi aktual. |
| **A2** | Scaffold `ethra-app` dan integrasi workspace | `bloom-rust` | `DONE` | `a8c5955` | Host Slint mandiri berjalan sebagai anggota workspace; Tauri dan sidecar tetap tidak berubah. |
| **B1** | PoC dua window, transparency, click-through, renderer | `bloom-rust` | `DONE` | `pending` | Dua window terpisah; overlay transparan; mode interactive/click-through diverifikasi di desktop Windows. |
| **B2–B3** | Mica, tray, RGBA dan hasil keputusan renderer | `bloom-rust` | `TODO` | `-` | Manual gate Windows 11 diperlukan. |
| **C** | EventBus, WindowController, settings compatibility | `bloom-rust` | `TODO` | `-` | Pertahankan seluruh key dan string settings. |
| **D** | Port domain backend core/Win32 | `bloom-rust` | `TODO` | `-` | Dipecah per domain, tiap subfase maksimal 4 file. |
| **E** | Design system Slint untuk Settings | `bloom-frontend` | `TODO` | `-` | Theme dan komponen dasar. |
| **F** | Migrasi Settings window dan bridge | `bloom-rust` + `bloom-frontend` | `TODO` | `-` | Keenam tab dan operasi file/settings. |
| **G** | Lengkapi Overlay dan integrasi native | `bloom-rust` + `bloom-frontend` | `TODO` | `-` | OSD, mixer, Alt+Tab, click-through, lifecycle. |
| **H** | QA independen dan finalisasi docs | `bloom-qa` + `bloom-docs` | `TODO` | `-` | Hanya setelah fase implementasi lulus. |

## 3. Log Progres & Debugging

### 2026-12-12 — Fase A1 — Sinkronisasi arsitektur aktual (`Orchestrator`)
- **File:** `docs/slint-migration-plan.md`, `docs/code-inventory.md`, `implementation_plan-003-prerequisites.md`.
- **Temuan/Debug:** Repo menjalankan workspace `ethra-core`, `ethra-win32`, `ethra-overlay`; belum memiliki `ethra-app`. `src-tauri` masih meng-host proses `ethra-overlay`. Key settings lama tetap berprefix `bloom-*`.
- **Verifikasi:** Review dokumen dan struktur Cargo; `cargo check --workspace` PASS, `git diff --check` bersih. **Commit:** `1c543f7`.

### 2026-12-12 — Fase A2 — Scaffold host Slint (`bloom-rust`)
- **File:** `Cargo.toml`, `Cargo.lock`, `crates/ethra-app/Cargo.toml`, `crates/ethra-app/src/main.rs`.
- **Temuan/Debug:** `ethra-app` membuka window Slint mandiri; tidak mengambil alih taskbar/AppBar dan tidak mengubah lifecycle sidecar Tauri.
- **Verifikasi:** `cargo check --workspace` PASS, `git diff --check` bersih. **Commit:** `a8c5955`.

### 2026-12-12 — Fase B1 — PoC window transparency (`bloom-rust`)
- **File:** `crates/ethra-app/Cargo.toml`, `crates/ethra-app/build.rs`, `crates/ethra-app/src/main.rs`, `ui/windows/poc.slint`.
- **Temuan/Debug:** Renderer Winit/software dipilih eksplisit; HWND overlay diatur setelah window tercipta; posisi awal pre-show sebelumnya diabaikan. CUA menunjukkan kedua surface dan alpha, serta klik diteruskan ke tombol di bawah hanya saat click-through aktif.
- **Verifikasi:** `cargo check --workspace`, `cargo clippy --workspace --all-targets`, `git diff --check` PASS; inspeksi manual Windows PASS untuk transparency dan dua mode hit-test. **Commit:** tercatat setelah checkpoint.

## 4. Ringkasan File Final

- Work in progress; diisi ulang setelah setiap fase dan difinalisasi setelah QA PASS.
