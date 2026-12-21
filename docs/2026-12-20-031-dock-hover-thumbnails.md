# #031 (2026-12-20) — Thumbnail saat hover di Dock

- **Urutan Plan:** `#031`
- **Tanggal Mulai:** 2026-12-20
- **Base Commit:** `d53dbe6`
- **Modul / Surface Terkait:** `dock` — Dock Slint mandiri
- **Mode Tugas:** `FEATURE`
- **Status Keseluruhan:** `COMPLETED` pada 2026-12-21 — QA software PASS, uji langsung Windows sebagian tertunda.

## 1. Tujuan & Keputusan yang Disetujui User

1. Tampilkan panel thumbnail dan judul window aplikasi saat hover pada item running di Dock, dengan easing dan grace period pointer.
2. Gunakan surface preview terpisah di samping Dock agar batas AppBar 64 px tidak berubah; capture berjalan off UI thread.
3. Plan FULL disetujui user untuk implementasi.

## 2. Pelacak Progres per Fase

| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| **Fase A** | Capture multi-HWND dan koordinasi worker | `bloom-rust` | `DONE` | `f13b658` | RGBA langsung, API PNG lama tetap tersedia |
| **Fase B** | UI preview hover dan easing | `bloom-frontend` | `DONE` | `e57f6e9` | Kartu dan animasi Slint |
| **Fase B2** | Koreksi posisi header | Orchestrator | `DONE` | `f8eefd0` | Header terpisah dari kartu pertama |
| **Fase C** | Posisi surface dan aktivasi HWND | `bloom-rust` + Orchestrator | `DONE` | `a7853cb` | Simulasi terisolasi tanpa takeover |
| **Fase D1/D2** | QA independen dan sinkronisasi docs | `bloom-qa` + `bloom-docs` | `DONE` | QA hingga `a7853cb` | Hasil dan batas uji dicatat di commit dokumentasi ini |

## 3. Log Progres & Debugging

### 2026-12-20 Fase A — Capture & state (`bloom-rust`)
- **File:** `crates/ethra-app/src/dock.rs`; reuse `crates/ethra-win32/src/thumbnail.rs`.
- **Temuan/Debug:** `all_hwnds` sudah berisi HWND dan judul; capture harus berjalan di worker dan hasil lama tidak boleh menimpa hover terbaru.
- **Verifikasi:** `cargo check --locked -p ethra-app` dan `git diff --check` PASS. Worker belum dipakai hingga integrasi Fase C. Satu permintaan tertunda dapat diganti dan hasil dikirim per HWND.

### 2026-12-21 Fase B — Panel Slint (`bloom-frontend`)

- `ui/windows/dock.slint` mengirim key dan titik tengah ikon, termasuk area pin. `app.slint` mengekspor panel dari `dock-preview.slint`.
- Panel bergeser dan memudar selama 220 ms, memakai ikon saat gambar belum tersedia dan menyediakan scroll untuk daftar panjang. `cargo check --locked -p ethra-app` dan diff-check PASS.

### 2026-12-21 Fase B2 — Perbaikan header

- Render Slint terisolasi memperlihatkan judul dan badge menimpa kartu pertama. Header kini punya posisi y eksplisit dan ikon serta badge berada di tengah baris.
- Render ulang 264×380 dengan dua kartu contoh memperlihatkan header terpisah, gambar, ikon cadangan dan judul terpotong dengan elipsis. Opasitas berubah saat buka dan tutup, lalu mencapai nol. Cargo check dan diff-check PASS.

### 2026-12-21 Fase C — Integrasi dan fokus

- `dock.rs` memperbarui grup HWND. `dock/preview.rs` mengatur jeda 100 ms, toleransi 180 ms, penutupan 220 ms, hasil worker dan klik sesuai HWND. Header diperbaiki di `f8eefd0`.
- Draf awal timer dikembalikan ke checkpoint B. Simulasi Windows pertama menemukan fokus berpindah saat show. `main.rs` memakai `with_active(false)` khusus --dock dan controller menerapkan kembali style setelah show.
- Check, Clippy, build ethra-app dan diff-check PASS. Dua siklus dengan pointer simulasi dan renderer software menunjukkan fokus tetap, rail 64 px, offset 0, panel 264×380, satu gambar dan satu fallback. Mutex Bloom aktif sehingga AppBar nyata dan klik pengguna belum diuji.

### 2026-12-21 09:37 Fase D1/D2 — QA independen dan dokumentasi

- PASS pada `d53dbe6..a7853cb` untuk `cargo check --locked -p ethra-app`, `cargo build --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, audit CodeGraph dan `git diff --check`. Dua warning lama di `audio.rs:143` dan `weather.rs:169`. Unit test tidak dijalankan.
- Uji terisolasi memakai capture HWND nyata dan satu HWND gagal. Klik simulasi Slint pada baris 1 lalu 0 memilih HWND yang sesuai. Pemanggilan aktivasi OS diganti stub.
- Saat mutex tersedia, jalankan `cargo run --locked -p ethra-app -- --dock`. Uji hover cepat antargrup, perpindahan ikon ke panel, klik tiap kartu, variasi DPI, batas AppBar dan pemulihan taskbar saat keluar.

## 4. Ringkasan File Final

- Rust — `crates/ethra-app/src/{dock,dock/preview,main}.rs` dan `crates/ethra-win32/src/thumbnail.rs`.
- Slint — `ui/windows/{app,dock,dock-preview}.slint`. Tidak ada perubahan IPC, event, setting atau dependensi.
- Dokumentasi — `dock_hover_thumbnails_plan.md`, dokumen ini, `docs/work-log.md`, `docs/modules/dock/MODULE.md` dan `docs/code-inventory.md`.
