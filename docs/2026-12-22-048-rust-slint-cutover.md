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

QA lokal 247 tes, Clippy, check, build frontend dan installer lulus. CI jarak jauh sedang diuji. E dan F tertahan sampai rilis nyata dan N−1.
