# #031 (2026-12-20) — Thumbnail saat hover di Dock

- **Urutan Plan:** `#031`
- **Tanggal Mulai:** 2026-12-20
- **Base Commit:** `d53dbe6`
- **Modul / Surface Terkait:** `dock` — Dock Slint mandiri
- **Mode Tugas:** `FEATURE`
- **Status Keseluruhan:** `IN_PROGRESS`

## 1. Tujuan & Keputusan yang Disetujui User

1. Tampilkan panel thumbnail dan judul window aplikasi saat hover pada item running di Dock, dengan easing dan grace period pointer.
2. Gunakan surface preview terpisah di samping Dock agar batas AppBar 64 px tidak berubah; capture berjalan off UI thread.
3. Plan FULL disetujui user untuk implementasi.

## 2. Pelacak Progres per Fase

| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| **Fase A** | Capture multi-HWND dan koordinasi worker | `bloom-rust` | `DONE` | `-` | RGBA langsung, API PNG lama tetap tersedia |
| **Fase B** | UI preview hover dan easing | `bloom-frontend` | `TODO` | `-` | Menampilkan gambar/title dan grace period |
| **Fase C** | Posisi surface dan aktivasi HWND | `bloom-rust` + Orchestrator | `TODO` | `-` | AppBar tetap 64 px |
| **Fase D1/D2** | QA independen dan sinkronisasi docs | `bloom-qa` + Orchestrator | `TODO` | `-` | Checklist visual Windows dicatat |

## 3. Log Progres & Debugging

### 2026-12-20 Fase A — Capture & state (`bloom-rust`)
- **File:** `crates/ethra-app/src/dock.rs`; reuse `crates/ethra-win32/src/thumbnail.rs`.
- **Temuan/Debug:** `all_hwnds` sudah berisi HWND dan judul; capture harus berjalan di worker dan hasil lama tidak boleh menimpa hover terbaru.
- **Verifikasi:** `cargo check --locked -p ethra-app` dan `git diff --check` PASS. Worker belum dipakai hingga integrasi Fase C. Satu permintaan tertunda dapat diganti dan hasil dikirim per HWND.

## 4. Ringkasan File Final

- *(diisi setelah semua fase selesai dan disinkronkan dengan diff akhir)*
