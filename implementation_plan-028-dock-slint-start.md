---
UserFacing: true
RequestFeedback: true
Summary: Rencana migrasi Dock Slint mandiri sebagai rail vertikal di tepi kiri monitor dengan data nyata, sebelum mengambil alih taskbar Windows.
---

# Rencana awal migrasi Dock ke Slint

## 1. Identitas

- **Tanggal plan:** `2026-12-19`
- **Urutan plan:** `#028` (nomor tertinggi pada `docs/work-log.md` adalah `#027`; entri lama memiliki beberapa nomor duplikat)
- **Modul/surface:** `dock` / `slint-migration`
- **Mode dan tier:** `REFACTOR` / `FULL`
- **Cakupan eksekusi plan ini:** fondasi dan vertical slice Fase 5A; Fase 5B–5D serta pengambilalihan taskbar direncanakan sebagai pekerjaan lanjutan dengan gate sendiri.
- **Work doc setelah plan disetujui:** `docs/2026-12-19-028-dock-slint-start.md`
- **Status:** implementasi awal lulus gate software; taskbar takeover dan Fase 5B–5D tetap belum dikerjakan.

## 2. Tujuan dan kondisi awal

Membuat Dock Slint yang dapat dijalankan mandiri lewat `ethra-app --dock`, menampilkan aplikasi terpin dan window aktif dari Windows sebagai rail vertikal yang menempel pada sisi kiri monitor, serta menjalankan aksi dasar pin, fokus, dan launch dengan data pengguna yang kompatibel. Hasil awal harus dapat diuji tanpa menyembunyikan taskbar asli atau mengaktifkan AppBar Dock.

Saat ini `ethra-app` hanya memilih `--settings` dan `--notch` di `crates/ethra-app/src/main.rs`; `ui/windows/app.slint` belum mengekspor Dock. Dock produksi masih di `src/Dock.tsx` dan IPC Tauri. `ethra-win32::appbar` baru memiliki `NotchAppBar`; taskbar hide dan watchdog masih dimiliki host Tauri. Audit `docs/modules/dock/MODULE.md` mencatat keputusan Bloom Tauri dan Slint sebagai aplikasi terpisah tanpa hybrid. Roadmap Fase 5A–5D memberi urutan fitur, tetapi belum menjelaskan gate mandiri ini.

## 3. Keputusan untuk review

> [!IMPORTANT]
> 1. Mulai dari Dock rail vertikal mandiri sebagai vertical slice 5A. Tidak mengubah jalur produksi Tauri/React selama plan ini.
> 2. Jalankan `ethra-app --dock` dengan taskbar Windows tetap terlihat. Pengambilalihan taskbar menunggu owner AppBar Dock, cleanup Quit/Restart, watchdog crash, dan smoke Windows yang terpisah.
> 3. Pertahankan format `pinned_apps.json`, identitas browser/PWA/profile, serta key dan nilai string `bloom-*` yang sudah ada. Audit path data Tauri yang tepat sebelum membaca atau menulis file pin dari Slint.
> 4. Kerjakan 5B preview/reorder, 5C extras/tray, dan 5D quick panels setelah 5A live-data lulus, masing-masing dalam rencana kecil berikutnya.

## 4. Blast radius dan kontrak

- **Window:** tambah `DockWindow` Slint dan jalur CLI `--dock` pada host mandiri. `dock` WebView Tauri tetap ada dan tidak diubah pada tahap ini.
- **Data dan aksi:** `src/Dock.tsx` memakai `get_active_windows`, `load_pinned_apps`, `save_pinned_apps`, `focus_app_windows`, `open_app`/`launch_new_instance`, serta logika `appIdentity` untuk browser host, PWA, dan profil. Port perilaku yang diperlukan ke `ethra-core` dan `ethra-win32`; bridge Slint memanggil Rust langsung, tanpa IPC Tauri baru.
- **Event:** Dock Tauri mendengar `dock-outside-click` dan `dock-win-number`. Keduanya dicatat sebagai kontrak 5A/5B; jangan menghapus emitter atau listener Tauri. Shortcut Win+1..9 pada Dock Slint hanya diaktifkan setelah hook dimiliki proses Slint dan tidak berbenturan dengan host Tauri.
- **Settings:** baca setting Dock dari `ethra-core` melalui format string kanonis `%APPDATA%/bloom/settings.json`; tidak menambah key pada plan ini. Amati perubahan eksternal dan bersihkan watcher saat keluar.
- **Lifecycle Windows:** belum mendaftarkan AppBar Dock, menyembunyikan taskbar, atau mengubah watchdog pada vertical slice. Saat takeover lanjutan, proses Slint harus menjadi owner tunggal AppBar/taskbar dan membuktikan restore pada Quit, Restart, Ctrl+C/close, serta force-kill.
- **Caller yang perlu diaudit:** `Dock.tsx`, `src/dockApps.ts`, `src-tauri/src/commands.rs`, `src-tauri/src/services.rs`, `src-tauri/src/utils.rs`, `crates/ethra-app/src/main.rs`, `crates/ethra-core/src/types.rs`, dan layanan Win32 yang akan dipakai ulang. Gunakan CodeGraph sebelum setiap edit untuk cakupan caller aktual.

## 5. Inventaris file target

| Layer | Referensi saat ini | Target plan #028 |
|---|---|---|
| Frontend Tauri, referensi perilaku | `src/Dock.tsx`, `src/Dock.css`, `src/dockApps.ts`, `src/dock-main.tsx` | Dibaca sebagai spesifikasi paritas; tidak diubah |
| Backend Tauri, referensi kontrak | `src-tauri/src/{commands,services,utils}.rs` | Dibaca untuk format pin, enumerasi, aksi, dan safety; tidak diubah kecuali ekstraksi minimal yang terbukti diperlukan |
| Model murni | `crates/ethra-core/src/{types,lib}.rs` | Tambah modul identitas/pengelompokan Dock dan tes unit yang menjaga browser/PWA/profile |
| Layanan Windows | `crates/ethra-win32/src/{lib,icon,window}.rs` dan modul terkait | Tambah adapter enumerasi/aksi aplikasi serta penyimpanan pin dengan batas ownership jelas; pakai ulang API yang ada |
| Host Slint | `crates/ethra-app/src/{main,notch,settings}.rs` | Tambah `dock.rs` sebagai bridge/owner window dan dispatch `--dock` |
| UI Slint | `ui/windows/app.slint`, `ui/theme/tokens.slint` | Tambah `ui/windows/dock.slint` dan ekspor dari `app.slint`; komponen strip dipisah bila file membesar |

## 6. Langkah eksekusi berurutan

1. **Fase A — kunci kontrak data dan batas proses.** Setelah persetujuan, buat work doc dengan base commit. Cocokkan path/schema `pinned_apps.json`, key Dock di `SETTINGS.md`, identitas browser/PWA/profile, dan perilaku aksi dari Dock Tauri. Catat fixture yang aman dan aturan hanya satu owner taskbar. **Subset:** work doc, `docs/slint-migration-plan.md` bila perlu untuk menegaskan tanpa hybrid. **Exit:** tabel kontrak dan keputusan path/schema dapat ditinjau; tidak ada kode runtime berubah. **Checkpoint:** `docs(dock): [Fase A] catat kontrak migrasi mandiri` setelah diff-check.
2. **Fase B — window Slint terisolasi.** Buat `DockWindow` vertikal dengan model fixture, ekspor di `app.slint`, dispatch `--dock`, dan bridge `dock.rs` yang memiliki startup/shutdown sederhana. Tempatkan rail setinggi monitor utama di tepi kiri tanpa AppBar/taskbar hide; pastikan Quit/close berhenti bersih. **Subset:** `ui/windows/dock.slint`, `ui/windows/app.slint`, `crates/ethra-app/src/main.rs`, `crates/ethra-app/src/dock.rs`. **Exit:** `cargo check/clippy/test --locked -p ethra-app`, `git diff --check`, smoke Windows window tampil/keluar di tepi kiri dan taskbar asli tetap terlihat. **Checkpoint:** `feat(dock): [Fase B] tambah shell Slint mandiri`.
3. **Fase C — model identitas dan pin.** Port aturan `appIdentity`, grouping browser/PWA/profile, serta load/save pin ke modul murni dan layanan penyimpanan yang menjaga file lama, invalid-file refusal, dan atomic write. Pecah menjadi C1 model dan C2 penyimpanan, masing-masing maksimal empat file. **Subset awal:** `crates/ethra-core/src/dock.rs`, `crates/ethra-core/src/lib.rs`; subset C2 ditetapkan setelah audit Fase A. **Exit:** unit test dari kasus `src/dockApps.ts`/`scripts/dockApps.test.ts` yang relevan, round-trip pin lama, check/Clippy/test workspace. **Checkpoint:** satu commit terverifikasi per C1/C2.
4. **Fase D — data window dan aksi nyata.** Sambungkan enumerasi HWND/window dan ikon RGBA dari layanan Win32 yang sudah ada; tambah helper minimal bila ada gap. Bridge memublikasikan daftar ke Slint di event loop, menghindari blocking UI dan membatalkan refresh saat shutdown. Pisahkan D1 enumerasi, D2 fokus/launch, D3 pin/unpin dan indikator running/focused; maksimal empat file per subfase. **Exit:** unit test untuk pemetaan murni, check/Clippy/test workspace; smoke Windows membuka/fokus aplikasi, pin bertahan sesudah restart, perubahan window muncul tanpa duplikasi browser/PWA. **Checkpoint:** satu commit per subfase PASS.
5. **Fase E — QA independen dan dokumentasi.** `bloom-qa` audit caller/paritas serta menjalankan `cargo check --locked --workspace`, `cargo clippy --locked --workspace --all-targets`, `cargo test --locked --workspace`, Tauri `cargo check --locked` bila kode shared tersentuh, dan `git diff --check`. Smoke `ethra-app --dock` memakai APPDATA fixture, lalu `bloom-docs` menyelaraskan work log, catatan modul Dock, inventory, serta work doc. **Exit:** QA PASS, taskbar asli tetap tersedia setelah launch/quit/crash smoke shell, dan semua perubahan tercatat. **Checkpoint:** commit QA fix bila perlu, lalu commit docs.

Fase berikutnya dibuat sebagai plan terpisah: **5A takeover** (AppBar empat sisi, mode fixed/smart/auto-hide, taskbar hide/watchdog/restore, shortcut Win+1..9), kemudian **5B** preview/reorder, **5C** extras/tray, **5D** quick panels. Masing-masing memiliki gate smoke multi-monitor, DPI, dan lifecycle sesuai fitur.

## 7. Verifikasi dan batas selesai

- **Selesai untuk #028:** Dock Slint mandiri menampilkan pin dan window aktif nyata, aksi dasar bekerja, data pin bertahan, build/test lulus, dan taskbar Windows tetap dapat dipakai sepanjang uji.
- **Belum menjadi cutover:** Dock Slint belum menggantikan taskbar; jangan menyatakan paritas penuh 5A–5D atau menghapus `dock.html`/`src/Dock.tsx`.
- **Disiplin repo:** cek `git status --short` sebelum tiap stage; stage hanya file fase aktif. Perubahan yang sudah ada pada `crates/ethra-overlay/src/bridge/controls.rs`, `crates/ethra-overlay/src/models.rs`, dan `docs/modules/dock/` tidak boleh ikut commit #028 tanpa audit kepemilikan. Tidak menjalankan `git add -A`.
