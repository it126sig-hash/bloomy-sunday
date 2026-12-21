# #039 (2026-12-21) — Installer Windows Full Slint dan Penghapusan React

- **Tanggal Plan:** `2026-12-21`
- **Urutan Plan:** `#039` (nomor terbaru di `docs/work-log.md` adalah #038)
- **Modul / Surface:** `slint-migration`, packaging, release pipeline
- **Mode & Tier:** `REFACTOR` | `FULL`
- **Path Work Doc:** `docs/2026-12-21-039-slint-installer-cutover.md`
- **Status:** Menunggu persetujuan rencana

## 1. Tujuan dan masalah

Menghasilkan aplikasi dan installer Windows yang sepenuhnya memakai host Slint/Rust, lalu menghapus React/Tauri lama dari root repository. `website/` tetap dikelola terpisah. Rencana migrasi menetapkan cutover setelah stabilitas Slint dan verifikasi rilis N-1; prasyarat itu harus diperiksa sebelum penghapusan.

## 2. Keputusan untuk ditinjau

1. Installer pilot memakai NSIS (`makensis`) yang tersedia di Windows runner; versi installer diambil dari `[workspace.package]` agar cocok dengan binary Rust.
2. React/Tauri dihapus hanya setelah installer Slint, update/release flow, serta smoke install dan uninstall Windows lulus. Jika prasyarat N-1 belum terpenuhi, rencana berhenti setelah packaging dan cleanup ditunda ke rencana cutover terpisah.
3. Perubahan lokal yang sudah ada pada `crates/ethra-overlay/src/bridge/controls.rs`, `crates/ethra-overlay/src/models.rs`, dan `dock_hover_thumbnails_plan.md` dipertahankan dan tidak dimasukkan ke commit migrasi.

## 3. Blast radius

- Aplikasi Rust/Slint: workspace `Cargo.toml`/`Cargo.lock`, `crates/`, `ui/`, binary `ethra-app`.
- Packaging: `.github/workflows/`, `scripts/`, installer resources, `RELEASE_CHECKLIST.md`, version metadata, updater manifest.
- Cutover akhir: hapus `src/`, `src-tauri/`, HTML entrypoints React, `vite.config.ts`, `tsconfig.json`, dan `package.json` root; pertahankan `website/` beserta workflow/dependensinya.
- Dokumentasi: `AGENTS.md`, `README.md`, `SETTINGS.md`, inventaris, log kerja, dan modul migrasi.
- Kontrak yang wajib dipertahankan: setting `bloom-*`, format updater/manifest dan signature, pemulihan taskbar/AppBar, identitas produk serta jalur data pengguna.

## 4. Fase eksekusi

1. **Fase A — Audit kesiapan dan rencana packaging** (Orchestrator; read-only): petakan workflow, skrip versi, updater, aset installer, jalur build Slint dan bukti syarat N-1. Exit: daftar file dan blocker konkret; tidak ada edit kode.
2. **Fase B — Installer Slint dan release pipeline** (spesialis Rust/packaging): implementasikan build release, installer, metadata versi, updater/manifest, dan workflow Windows. Exit: build installer dari checkout bersih, verifikasi signature/manifest, install-update-uninstall smoke test, dan taskbar pulih pada exit/crash.
3. **Fase C — Gate cutover N-1** (QA independen): validasi instalasi dan upgrade di Windows serta bukti rilis N-1. Jika belum ada bukti, berhenti di sini tanpa menghapus aplikasi React.
4. **Fase D — Hapus React/Tauri** (spesialis Rust + docs, dalam subfase kecil): hapus hanya entrypoints/dependensi React/Tauri root yang tidak dipakai website; rapikan workflow, dokumentasi, dan inventaris. Exit: pencarian menunjukkan tidak ada runtime/dependency React/Tauri app utama; website masih build; Rust/Slint checks lulus.
5. **Fase E — QA akhir dan sinkronisasi docs** (QA, lalu docs): audit callers/references, jalankan `cargo check --workspace`, `cargo clippy --workspace --all-targets`, `cargo test --workspace`, pemeriksaan installer dan website, `git diff --check`; perbarui log, modul, inventaris dan work doc. Buat checkpoint konvensional terpisah per fase terverifikasi.

## 5. Batas kerja dan file

- Fase A belum mengubah file.
- Fase B menyentuh hanya file packaging, workflow dan skrip versi yang terpetakan pada audit.
- Fase D menyentuh penghapusan root React/Tauri dan dokumentasi terkait; `website/` dikecualikan.
- Tidak mengubah tiga file lokal yang sudah dirty kecuali pengguna meminta secara eksplisit.

## 6. Verifikasi

- Rust workspace: `cargo check --workspace`, `cargo clippy --workspace --all-targets`, `cargo test --workspace`.
- Installer: build pada Windows, install bersih, launch seluruh mode Slint, upgrade N-1, uninstall, verifikasi updater manifest/signature, serta force-kill dan pemulihan taskbar.
- Website: validasi skrip build yang terdefinisi di `website/`.
- Cutover: audit referensi React/Tauri untuk aplikasi utama, cek file workflow dan release scripts, `git diff --check`.

