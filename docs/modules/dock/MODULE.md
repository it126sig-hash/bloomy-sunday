# Modul Dock

## Status

Dock Slint mandiri tersedia melalui `ethra-app --dock` sebagai rail vertikal di tepi kiri. Untuk satu monitor dan setelan `bloom-dock-enabled=true`, `bloom-dock-mode=fixed`, `bloom-dock-position=left`, `bloom-dock-display=primary`, Dock mengambil alih taskbar native dan menghitung sisa ruang untuk AppBar setelah takeover. Taskbar memiliki marker kompatibel Tauri, restore saat close normal, dan child watchdog untuk force-kill; smoke Windows mengonfirmasi taskbar serta bounds awal kembali. Mode smart/peek, edge lain, dan multi-monitor mempertahankan taskbar native. Shell menampilkan pin dari `%APPDATA%/com.sehaz.bloom/pinned_apps.json` dan window aktif native; klik dapat fokus atau meluncurkan aplikasi, serta pin/unpin tersimpan dengan format Tauri. Hover pada aplikasi berjalan membuka panel thumbnail di kanan rail. Klik kartu memilih satu HWND dari grup aplikasi. Parity klik kedua untuk minimize/siklus multi-window, profile-aware launch, reorder, extras/tray, dan quick panels masih tersisa.

Slider `bloom-dock-width` mengubah lebar Dock 40–64 px logis (awal 48) tanpa restart. Ikon dan area klik mengikuti lebar aktual. Pada desktop uji, Explorer tetap menyisakan 48 px sehingga ada ruang 8 px di kanan Dock saat lebarnya 40 px.

Taskbar takeover memiliki satu mode aman awal. Sebelum konfigurasi didukung, jalankan Dock dengan taskbar native tetap terlihat; perluasan smart/peek, edge lain, dan multi-monitor memerlukan visibility policy serta owner AppBar per display.

## Preview jendela Dock Slint

- `ui/windows/dock.slint` mengirim identitas aplikasi dan posisi ikon. `ui/windows/app.slint` mengekspor panel dari `ui/windows/dock-preview.slint` yang menampilkan daftar bergulir dengan judul dan ikon cadangan.
- `crates/ethra-app/src/dock.rs` memasok grup HWND dan worker. `crates/ethra-win32/src/thumbnail.rs` menyediakan piksel RGBA tanpa mengubah API PNG. Hasil permintaan lama diabaikan.
- `crates/ethra-app/src/dock/preview.rs` mengatur jeda buka 100 ms, toleransi keluar 180 ms, animasi tutup 220 ms dan target klik. Panel memakai window tersendiri yang menempel di sisi kanan Dock. Dua lengkungan cekung menyatukan panel dengan Dock saat panel mengembang dari ikon dan menyusut kembali. Untuk menjaga fokus, `main.rs` memakai `with_active(false)` khusus `--dock` dan controller menerapkan ulang style setelah panel muncul.
- Callback internal Slint tidak mengubah IPC, event Tauri, key `bloom-*`, lease atau watchdog.

## Change Log

- 2026-12-17 — Audit kesiapan Dock dan catat blocker: keputusan no-hybrid belum tercermin konsisten pada strategi/urutan roadmap; Dock Slint belum memiliki bridge/window; gerbang smoke migrasi sebelumnya masih pending.
- 2026-12-19 — #028 membangun `DockWindow`/`--dock`, identitas dan grouping window di core, enumerator HWND/AUMID di Win32, refresh live-data/ikon, fokus/launch dasar, serta simpan pin atomik. Check/Clippy/test workspace PASS; taskbar takeover tetap belum dilakukan.
- 2026-12-19 — #028 Fase F mengubah strip awal horizontal menjadi rail vertikal penuh monitor di tepi kiri; smoke Windows menampilkan orientasi dan posisi sesuai acuan. Taskbar tetap terlihat.
- 2026-12-19 — #029 menambahkan AppBar ABE_LEFT, mutex `BloomSingleInstance`, taskbar lease dan marker Tauri-compatible, watchdog sebelum renderer, recovery normal/force-kill, serta fallback untuk mode/edge/display/monitor yang belum didukung. Check/Clippy/test PASS; smoke Windows fixed-left pada APPDATA sementara mengonfirmasi normal close dan force-kill memulihkan taskbar visible ke bounds awal. Mode smart/peek dan multi-monitor tetap fallback.
- 2026-12-19 — #030 memperbaiki posisi tepi kiri Dock (`apply_overlay_styles`, `set_position` awal, retry `SetWindowPos` + verifikasi `GetWindowRect`, log offset `ABM_QUERYPOS`) dan mendesain ulang `ui/windows/dock.slint` menjadi tampilan kapsul vertikal sesuai referensi Bloom (logo Start 4-pane, kapsul aplikasi, indikator kiri accent, divider pinned/running, label vertikal Desktop, kapsul system, jam vertikal `GetLocalTime`, bell, tombol close hover-only). QA workspace PASS (205/205 tes); smoke visual Windows pending.
- 2026-12-21 — [#032](../../2026-12-21-032-dock-edge-morph.md) memperbaiki posisi tepi kiri, menambah slider lebar dan morph thumbnail, serta memulihkan taskbar jika penempatan gagal. QA PASS.
- 2026-12-21 — [FEATURE] [#031](../../2026-12-20-031-dock-hover-thumbnails.md) menambahkan preview per HWND, memperbaiki posisi header dan menjaga fokus saat hover (`f13b658`, `e57f6e9`, `f8eefd0`, `a7853cb`). QA dan simulasi Windows PASS. AppBar produksi, aktivasi nyata, hover cepat dan variasi DPI masih perlu diuji.
