---
UserFacing: true
RequestFeedback: false
Summary: Plan FULL untuk menampilkan thumbnail window aplikasi Dock Slint dengan transisi easing saat hover tanpa mengubah batas AppBar.
---

# Plan Thumbnail Hover Aplikasi Dock

## 1. Identitas Plan

- **Tanggal Plan:** `2026-12-20`
- **Urutan Plan:** `#031` (melanjutkan perbaikan posisi dan kapsul Dock #030)
- **Modul/Surface:** `dock` — Dock Slint mandiri (`ethra-app --dock`)
- **Mode & Tier:** `FEATURE` | `FULL`
- **Work doc:** [Progres implementasi](docs/2026-12-20-031-dock-hover-thumbnails.md)

## 2. Tujuan & Masalah

Saat pointer hover ke aplikasi yang sedang berjalan di rail Dock, tampilkan panel di sisi kanan rail berisi thumbnail dan judul setiap window milik aplikasi itu. Panel muncul dan menghilang dengan easing, memberi jeda singkat saat pointer berpindah dari ikon Dock ke panel. Capture thumbnail memakai API HWND yang sudah ada dan berjalan di worker agar UI tidak macet.
  
## 3. Keputusan yang Perlu Review User

> [!IMPORTANT]
> 1. Preview berupa surface window Slint terpisah yang ditempel di sisi kanan Dock. Lebar window AppBar Dock tetap 64 px agar reservasi taskbar tidak berubah.
> 2. Isi panel memakai screenshot window kecil dengan judul; jika capture sebuah HWND gagal, tampilkan kartu judul/ikon sebagai fallback.
> 3. Hover keluar memakai grace period pendek supaya pointer dapat masuk ke panel. Klik thumbnail mengaktifkan HWND spesifik melalui jalur aktivasi Dock yang sama.
> 4. Tidak menambah key settings, IPC, event, atau dependency.

## 4. Blast Radius

- `ui/windows/dock.slint`: callback hover dan komponen surface preview, animasi masuk/keluar, daftar thumbnail.
- `crates/ethra-app/src/dock.rs`: pengambilan window milik item aktif, capture thumbnail di worker, koordinasi state dan posisi preview, serta aktivasi HWND pilihan.
- `crates/ethra-win32/src/thumbnail.rs::capture_hwnd_to_base64`: dipakai kembali; tidak perlu mengubah API capture kecuali pemeriksaan implementasi menemukan kebutuhan yang tidak dapat ditangani oleh adapter Dock.
- `crates/ethra-app/src/dock_model.rs` / `ethra-core::types::AppInfo`: `all_hwnds` sudah membawa HWND dan judul window; kontrak data publik tidak perlu diubah.
- Tidak mengubah Tauri IPC, event, settings, `tauri.conf.json`, capabilities, dependency, atau lifecycle taskbar/AppBar. AppBar utama tetap 64 px dan jalur lease/watchdog tetap berada pada implementasi saat ini.
- Scope mengabaikan perubahan lokal yang sudah ada di `crates/ethra-overlay/src/bridge/controls.rs` dan `crates/ethra-overlay/src/models.rs`.

## 5. File Inventory

### Rust Backend

- [`crates/ethra-app/src/dock.rs`](crates/ethra-app/src/dock.rs) — bridge callback hover, capture worker, penempatan surface preview, aktivasi window terpilih.
- [`crates/ethra-win32/src/thumbnail.rs`](crates/ethra-win32/src/thumbnail.rs) — API capture yang dipakai ulang; perubahan hanya jika adapter yang dibutuhkan belum tersedia.

### Frontend / Slint UI

- [`ui/windows/dock.slint`](ui/windows/dock.slint) — hover/leave item dan tampilan preview yang dianimasikan.

## 6. Rencana Perubahan & Kontrak Publik

- Callback hover mengirim key item dan posisi vertikal ikon; Rust mencari `DockItem.app.all_hwnds` dan meng-capture thumbnail pada worker.
- Gunakan generation/request token agar hasil hover lama tidak mengganti preview aplikasi yang lebih baru. Preview diurutkan mengikuti urutan window yang diberikan oleh enumerator.
- Surface preview hanya muncul untuk item running dengan setidaknya satu HWND. Item tanpa beberapa window dapat tetap menampilkan satu preview.
- Surface preview tidak mengambil fokus saat pointer hover. Klik kartu mengaktifkan HWND kartu itu; penutupan/lepas pointer menyembunyikan surface tanpa mengganggu dock, AppBar, taskbar lease atau watchdog.
- Tidak ada kontrak IPC/Event/Settings baru.

## 7. Fase Eksekusi Kecil

| Fase | Lingkup (maks. 1–4 file) | Agen | Exit criteria | Checkpoint |
|---|---|---|---|---|
| **A — Capture & state** | Koordinasi capture multi-HWND di `crates/ethra-app/src/dock.rs`; reuse API Win32 yang ada | `bloom-rust` | Capture dikerjakan off UI thread; request lama dibatalkan/diabaikan; `cargo check --locked -p ethra-app` lulus | `feat(dock): [Fase A] siapkan capture thumbnail hover` |
| **B — Preview surface & easing** | Hover callback dan panel preview di `ui/windows/dock.slint` | `bloom-frontend` | Panel menampilkan gambar/judul, transisi easing dua arah, dan grace period pointer; Slint compile/check lulus | `feat(dock): [Fase B] tampilkan preview easing` |
| **C — Posisi & aktivasi** | Integrasi posisi, window ownership, dan klik HWND di `crates/ethra-app/src/dock.rs` | `bloom-rust` + Orchestrator | Preview muncul di sisi kanan rail, klik mengaktifkan HWND benar, AppBar tetap pada bounds rail 64 px; cargo check/clippy dan smoke Windows lulus | `feat(dock): [Fase C] tautkan preview ke window aktif` |
| **D — QA & docs** | QA independen, work log, work doc dan `docs/modules/dock/MODULE.md` | `bloom-qa`, lalu Orchestrator | QA software PASS; checklist visual Windows dicatat; docs sesuai perubahan dan batas verifikasi | `docs(dock): [Fase D] catat thumbnail hover` |

## 8. Strategi QA & Dokumentasi

- **Software:** `cargo check --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, dan `git diff --check`.
- **Callers/kontrak:** CodeGraph caller audit untuk callback dan capture; pastikan tidak ada kontrak IPC/Event/Settings baru serta perubahan hanya menyentuh Dock Slint mandiri.
- **Smoke Windows:** hover satu aplikasi dengan beberapa window, lihat thumbnail/title; bergerak dari ikon ke panel tanpa flicker; pindah cepat antar aplikasi; klik tiap kartu untuk mengaktifkan HWND yang sesuai; uji capture gagal/fallback; pastikan sisi Dock tetap menempel di tepi kiri dan taskbar/AppBar bounds tidak berubah; tutup normal dan pastikan lease/watchdog tetap bekerja.
- **Docs setelah QA PASS:** finalisasi work doc #031, catat hasil di `docs/work-log.md`, perbarui catatan modul Dock dan inventaris kode.
