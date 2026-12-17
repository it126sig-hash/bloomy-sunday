# Plan #016 — Stabilkan hover dan ubah shell idle Notch

- **Tanggal Plan:** `2026-12-17`
- **Urutan Plan:** `#016` (setelah `#015` pada `docs/work-log.md`)
- **Modul/Surface:** `notch` / Slint
- **Mode & Tier:** `BUGFIX + UI_POLISH` / `FULL`
- **Path Work Doc:** `docs/2026-12-17-016-notch-hover-shell.md`
- **Base Commit:** `66e2536`
- **Status Plan:** DISETUJUI MELALUI PERMINTAAN IMPLEMENTASI PENGGUNA

## 1. Tujuan

Idle Notch saat ini tampil sebagai kapsul. Pengguna menginginkan surface kecil berpanel dan bersudut seperti Alt+Tab, tetap menempel di tengah tepi atas. Saat pointer berpindah ke deretan tab, hit testing selama resize dapat mengirim hover-leave dan hover-enter berulang; tween native langsung berbalik sehingga panel berkedip atau baru selesai membuka setelah pointer menjauh.

## 2. Keputusan Implementasi

1. Ubah idle menjadi panel kecil Alt+Tab-style dengan sudut jelas, bukan kapsul; target awal 280×56 px, surface dan border memakai `EthraTheme`.
2. Pertahankan geometri terbuka sekarang (460×220 px; Calendar 460×560 px), tab aktif berlabel, dan label tab lain tersembunyi.
3. Jangan mulai morph mengecil pada hover-leave pertama. Gunakan grace period singkat dan verifikasi pointer terhadap geometri panel; batalkan close bila pointer kembali atau masih di panel.
4. Pertahankan pin `expanded`, media visualizer, posisi center horizontal dan anchoring tepi atas/bawah.
5. Tidak menambah window, IPC Tauri, event backend, settings, dependency, atau hook AppBar baru.

## 3. Blast Radius dan File

- `ui/windows/notch.slint`: geometri idle, surface, hit area hover, dan callback internal.
- `crates/ethra-app/src/notch.rs`: target native idle, debounce leave, pemeriksaan pointer saat grace period, dan tween yang tidak berbalik pada hover transien.
- `ui/panels/alttab.slint` dan `ui/theme/tokens.slint`: referensi baca-saja.
- Tidak mengubah React `website/`, manifest window, kontrak IPC/event/settings, atau lifecycle taskbar/AppBar.

## 4. Fase Kerja

| Fase | Langkah bernomor dan tanggung jawab | Agen | File | Exit Criteria | Checkpoint |
|---|---|---|---|---|---|
| A | 1) Jadikan hover state dikontrol host Rust, bukan langsung dilepas saat `TouchArea` mengirim leave. 2) Tambahkan grace period dan pemeriksaan posisi kursor terhadap panel. 3) Jangan balik arah tween selama pointer masih dalam panel, hormati pin. | `bloom-frontend` + `bloom-rust` | `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs` | Check/test/Clippy app crate PASS; unit test helper kondisi leave lulus; diff-check PASS. | `fix(notch): [Fase A] stabilkan hover panel` |
| B | 1) Ubah bentuk idle menjadi panel kecil bersudut dengan surface Alt+Tab. 2) Samakan preferred/native size dan radius. 3) Pastikan hover/tab/click tetap merespons. | `bloom-frontend` + `bloom-rust` | `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs` | Slint compile; check/test/Clippy app crate dan diff-check PASS; idle bukan kapsul serta panel tetap di top edge. | `feat(notch): [Fase B] ganti kapsul idle` |
| C | QA independen, caller/invariant audit, dan reproducer Windows tertulis. | `bloom-qa` | read-only | PASS; smoke manual ditandai pending bila belum dijalankan oleh pengguna. | tidak commit kode |
| D | Work log, module Notch, work doc finalisasi. | `bloom-docs` | docs terpilih | Dokumen sinkron, perubahan lama working tree tetap tak tersentuh. | `docs(notch): [Fase D] catat hover panel` |

## 5. QA dan Reproducer Manual

- Jalankan `cargo check --locked -p ethra-app`, `cargo test --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, dan `git diff --check`.
- Reproducer Windows: `cargo run --locked -p ethra-app -- --notch`; arahkan kursor dari bawah ke idle panel, lalu sapukan perlahan melewati ikon dan label tab tanpa klik, lalu keluar ke bawah. Ulangi masuk dari sisi kiri/kanan serta pada tab Media dan Calendar.
- PASS manual: panel membuka saat hover masuk, tidak berkedip selama perpindahan tab, mengecil setelah pointer keluar penuh, tetap terbuka saat dipin, dan idle panel bersudut berada di tengah tepi atas.
