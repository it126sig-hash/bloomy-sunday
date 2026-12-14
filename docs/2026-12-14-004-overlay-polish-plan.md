# Plan #004: penyempurnaan overlay Slint

- Tanggal: 2026-12-14
- Area: overlay dan Alt+Tab; UI_POLISH / FULL
- Dasar: 76e0fa1

1. Fase A: perbaiki kontur panel Alt+Tab dan controls pada kedua sambungan tepi, dengan border hanya pada sisi yang terlihat. Pertahankan interaksi, setting posisi, dan clipping.
2. Fase B: telusuri biaya animasi dan terapkan optimasi yang aman bagi transparansi, tanpa mengklaim 60 fps tanpa pengukuran.
3. Fase C: QA independen, pemeriksaan workspace Rust dan verifikasi visual Windows bila tersedia.
4. Fase D: dokumentasikan hasil, keterbatasan pengujian, dan checkpoint.

Kontrak event dan settings tetap; animasi dan tampilan harus bekerja untuk posisi kiri dan kanan. Overlay saat ini memakai renderer software karena masalah alpha sebelumnya. Jangan mengganti renderer tanpa verifikasi runtime yang memadai.
