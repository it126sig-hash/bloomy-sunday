# Migrasi desktop Ethra

2026-12-22 · #048 · FULL · Base Commit `534ccd0` · IN PROGRESS

[Plan](../implementation_plan-048-rust-slint-cutover.md). Tree website awal `ee54bfa93d3fcca578ce115e9b4b7adb80246613`. Jalur lama dilindungi sampai fase E lulus.

## Log verifikasi

### A · setelah 8ee0954

YAML, check, Clippy, tes dan build kedua executable lulus lokal. Pengguna mengizinkan push branch dan workflow tanpa publikasi.

### B1 · setelah 34244dd

Fixture build offline, rollback, versi salah dan mismatch lulus. Versi tetap 0.1.0.

### B2 · setelah 172325e

146 tes lulus, fokus memakai HWND. Rekonsiliasi tray dan pengeditan folder di core belum terhubung ke UI Slint.

### C1 · setelah 27b9d0c

Ed25519 untuk metadata, batas ukuran, versi, target dan SHA-256. Check, Clippy dan 4 tes lulus.

### C2a · setelah 7f45eff

Pembaruan otomatis sesuai preferensi, verifikasi ulang dan tunggu launcher. Check, Clippy, 73 tes dan kompilasi NSIS lulus.

### C2b · setelah 37fd46c

Status kanal, versi dan pemasangan manual di worker. Check, Clippy dan 73 tes lulus.

### C3 · setelah 86581ad

Check, Clippy dan 5 tes dengan kunci uji lulus. Belum ada kanal publik.

### D · setelah 856312c

Validasi YAML dan PowerShell lulus. Mode kandidat bertanda tangan opsional. Tidak ada publikasi.

### G1 · setelah e045e41

QA lokal 247 tes, Clippy, check, build frontend dan installer lulus. E dan F tertahan sampai rilis nyata dan N−1.

### G2 · bukti cabang kandidat

Cabang `codex/048-ethra-desktop` memakai cherry-pick dari pekerjaan lokal. Hash di judul log awal merujuk riwayat lokal. Checkpoint cabang kandidat adalah A `ad0f161`, B1 `26b0764`, B2 `c926409`, C1 `5ec0d2b`, C2a `7bee5bc`, C2b `2d4931d`, C3 `9876796`, D `6056aa3` dan G1 `dafdcfc`.

| Tahap | Status dan bukti |
|---|---|
| A–D | Selesai untuk implementasi dan pengujian lokal. [CI Windows](https://github.com/it126sig-hash/bloomy-sunday/actions/runs/51017835498) lulus pada `9876796`. |
| D | [Kandidat tanpa tanda tangan](https://github.com/it126sig-hash/bloomy-sunday/actions/runs/51018252564) lulus pada `6056aa3`. Runner Windows menguji instalasi baru, instalasi ulang versi sama, validasi berkas, registry, shortcut dan uninstall. SHA-256 installer hasil unduhan `D6264DC452F2917239ECDE528E399572A9294E1CC811BB8D5EEE4790441B4980`. |
| E | Tertahan. [CodeQL](https://github.com/it126sig-hash/bloomy-sunday/actions/runs/51012527916) gagal karena code scanning nonaktif. Analisis Rust dibatalkan. Izin hanya mencakup push cabang dan workflow tanpa publikasi. |
| F | Tertahan sampai distribusi Slint bertanda tangan, verifikasi kanal produksi dan pembaruan dari versi berbeda melalui Settings terbukti. Jalur Tauri dan React desktop tetap tersedia. |
| G | Parsial. Dokumentasi mengikuti hasil yang tersedia, tanpa klaim migrasi produksi selesai. |

## Batas verifikasi

Uji kandidat belum membuktikan registrasi notifikasi bertanda tangan, interaksi panel langsung, pemulihan taskbar saat crash atau preservasi data saat upgrade. Uji tanda tangan lokal memakai kunci uji. Rekonsiliasi tray dan penyuntingan folder masih berupa helper core. Fokus memakai HWND aktual. Seluruh `website/` termasuk dependensi React tetap dilindungi.

## Ringkasan berkas #048

- CI dan distribusi di `.github/workflows/{ci,codeql,slint-installer}.yml`, `scripts/{set-ethra-version,build-slint-installer,test-slint-installer}.ps1` dan `installer/bloom-slint.nsi`.
- Workspace di `Cargo.toml`, `Cargo.lock`, `crates/ethra-app/Cargo.toml` dan `crates/ethra-updater/Cargo.toml`.
- Updater di `crates/ethra-updater/src/{lib,tests,bin/ethra-update}.rs`.
- Integrasi di `crates/ethra-app/src/{dock_model,launcher,main,settings,settings_updates,updates}.rs`, `crates/ethra-core/src/{dock,dock_extras,tray}.rs` dan `ui/windows/settings.slint`.
- Dokumen di `implementation_plan-048-rust-slint-cutover.md`, `RELEASE_CHECKLIST.md`, `docs/2026-12-22-048-rust-slint-cutover.md`, `docs/code-inventory.md`, `docs/modules/slint-migration/MODULE.md` dan `docs/work-log.md`.
