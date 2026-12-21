# #039 (2026-12-21) — Log Progres & Debugging: Installer Slint dan Cutover React

- **Urutan Plan:** `#039`
- **Tanggal Mulai:** 2026-12-21
- **Base Commit:** `aefbf53`
- **Modul / Surface Terkait:** `slint-migration`, packaging, release pipeline
- **Mode Tugas:** `REFACTOR`
- **Status Keseluruhan:** `IN_PROGRESS`

## 1. Tujuan & Keputusan yang Disetujui User
1. Bangun installer Windows untuk host Slint/Rust dan hapus React/Tauri setelah installer serta gate upgrade N-1 terverifikasi. Website tetap terpisah.
2. Pertahankan perubahan lokal pada dua file Rust dan `dock_hover_thumbnails_plan.md`.

## 2. Pelacak Progres per Fase
| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| **Fase A** | Audit packaging dan cutover gate | Orchestrator | `DONE` | - | Jalur release Tauri teridentifikasi; bukti N-1 Slint belum tersedia. |
| **Fase B** | Installer Slint dan pipeline release | Orchestrator | `DONE` | `e36b380` | Installer dikompilasi, install/uninstall smoke lulus; workflow CI disiapkan. |
| **Fase B2** | Satu launcher Bloom untuk Dock, Notch, dan Overlay | Orchestrator, QA | `DONE` | `cd647f9` | Build release, NSIS, dan smoke Windows lulus. |
| **Fase C** | QA installer dan gate N-1 | QA | `BLOCKED` | - | Perlu workflow artifact dan rilis N-1 Slint nyata; belum dipublikasikan. |
| **Fase D** | Hapus React/Tauri | Rust + docs | `TODO` | - | Bergantung Fase C PASS. |
| **Fase E** | QA akhir dan sinkronisasi docs | QA + docs | `TODO` | - | Bergantung Fase D. |

## 3. Log Progres & Debugging
### 2026-12-21 — Fase B2: Jalankan seluruh shell dari satu shortcut
1. Jalankan Dock, Notch, dan Overlay dari launcher Bloom serta pindahkan akses Settings dan Quit ke tray Bloom.
2. Sertakan kedua executable release GUI di installer dan pertahankan satu shortcut Bloom.
3. Uji startup dari paket terpasang, pencegahan launcher ganda, terminasi worker dan uninstall pada Windows.

- **Hasil smoke:** satu shortcut Bloom, dua executable dengan Windows GUI subsystem, dan tiga worker terpasang berjalan dari launcher. Permintaan Settings memakai launcher yang sama. Instans launcher kedua keluar dengan kode 0. Semua worker berhenti saat launcher dihentikan paksa. Silent uninstall menghapus folder, shortcut dan registry.
- **QA:** workspace check, Clippy, 212 unit test, release build, NSIS dan audit independen launcher lulus. Dua warning Clippy lama tetap tercatat.
- **Cakupan:** uji menjalankan worker dengan APPDATA terisolasi. Interaksi visual Overlay, Quit melalui menu tray, dan upgrade rilis N-1 belum diuji. Installer lokal dibangun dari checkout yang juga berisi perubahan Overlay milik pengguna.

### 2026-12-21 — Fase B: Pilot installer Slint
- **File:** `installer/bloom-slint.nsi`, `installer/assets/bloom.ico`, `scripts/build-slint-installer.ps1`, `.github/workflows/slint-installer.yml`.
- **Hasil:** menambahkan installer per-user NSIS dengan shortcut Notch/Dock/Settings dan uninstall registry entry; nama/version installer dibaca dari `[workspace.package]` supaya sama dengan versi executable Rust; skrip menambahkan checksum SHA-256; workflow manual menjalankan workspace check/Clippy/test, build release dan mengunggah installer sebagai artifact 30 hari.
- **QA software:** `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked`, dan `cargo build --release --locked -p ethra-app` lulus. Clippy menampilkan dua warning lama tentang range pattern di `crates/ethra-win32/src/audio.rs:143` dan `crates/ethra-app/src/weather.rs:169`.
- **Packaging:** `artifacts/Bloom-Slint_0.1.0_x64-setup.exe` dibuat bersama SHA-256. Isolated silent install/uninstall smoke PASS: exit 0 untuk keduanya; shortcut Start Menu dan HKCU uninstall key terhapus. Smoke pertama menemukan ikon tertinggal karena nama file mismatch; installer diperbaiki menggunakan output name `icon.ico`, lalu smoke ulang memastikan direktori kosong/terhapus.
- **Batas cutover:** workflow manual belum dijalankan di GitHub; stable Tauri release belum diganti dan belum ada rilis N-1 Slint. Installer belum ditandatangani. Fase C (rilis nyata dan upgrade N-1) masih menjadi gate sebelum penghapusan React/Tauri.
- **Checkpoint:** `e36b380`.

### 2026-12-21 — Fase A: Audit kesiapan
- **File:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `scripts/bump-version.mjs`, `scripts/release.mjs`, `scripts/verify-updater.mjs`, `Cargo.toml`, `crates/ethra-app/Cargo.toml`, `RELEASE_CHECKLIST.md`.
- **Temuan:** Release saat ini membangun Tauri/NSIS dari `src-tauri`, memerlukan Bun, dan verifier updater membaca kontrak Tauri. Slint tersedia sebagai workspace `ethra-app` versi workspace `0.1.0`; workflow CI belum membangun Slint. Tidak ditemukan jalur installer Slint.
- **Gate:** `RELEASE_CHECKLIST.md` mensyaratkan installer fresh dan upgrade N-1, tetapi catatan migrasi menunjukkan Slint dan Tauri masih side-by-side. Tidak ada bukti rilis N-1 Slint; hapus React/Tauri belum aman. Akses tag lokal tidak membuktikan adanya rilis Slint.
- **Verifikasi:** audit source/workflow, `git status`, dan CodeGraph selesai; tidak menjalankan build pada fase audit. **Commit:** belum ada.

## 4. Ringkasan File Final
- Fase B mencakup workflow installer manual, skrip build/checksum, konfigurasi NSIS dan ikon, release checklist, serta catatan rencana/work log.
- Artefak lokal berada di `artifacts/Bloom-Slint_0.1.0_x64-setup.exe` dan diabaikan Git; belum dipublikasikan.

