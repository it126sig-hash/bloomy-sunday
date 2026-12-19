# Modul Dock

## Status

Dock Slint mandiri tersedia melalui `ethra-app --dock` sebagai rail vertikal di tepi kiri. Untuk satu monitor dan setelan `bloom-dock-enabled=true`, `bloom-dock-mode=fixed`, `bloom-dock-position=left`, `bloom-dock-display=primary`, Dock terdaftar sebagai AppBar lalu mengambil alih taskbar native. Taskbar memiliki marker kompatibel Tauri, restore saat close normal, dan child watchdog untuk force-kill; smoke Windows mengonfirmasi taskbar serta bounds awal kembali. Mode smart/peek, edge lain, dan multi-monitor mempertahankan taskbar native. Shell menampilkan pin dari `%APPDATA%/com.sehaz.bloom/pinned_apps.json` dan window aktif native; klik dapat fokus atau meluncurkan aplikasi, serta pin/unpin tersimpan dengan format Tauri. Parity klik kedua untuk minimize/siklus multi-window, profile-aware launch, preview/reorder, extras/tray, dan quick panels masih tersisa.

Taskbar takeover memiliki satu mode aman awal. Sebelum konfigurasi didukung, jalankan Dock dengan taskbar native tetap terlihat; perluasan smart/peek, edge lain, dan multi-monitor memerlukan visibility policy serta owner AppBar per display.

## Change Log

- 2026-12-17 — Audit kesiapan Dock dan catat blocker: keputusan no-hybrid belum tercermin konsisten pada strategi/urutan roadmap; Dock Slint belum memiliki bridge/window; gerbang smoke migrasi sebelumnya masih pending.
- 2026-12-19 — #028 membangun `DockWindow`/`--dock`, identitas dan grouping window di core, enumerator HWND/AUMID di Win32, refresh live-data/ikon, fokus/launch dasar, serta simpan pin atomik. Check/Clippy/test workspace PASS; taskbar takeover tetap belum dilakukan.
- 2026-12-19 — #028 Fase F mengubah strip awal horizontal menjadi rail vertikal penuh monitor di tepi kiri; smoke Windows menampilkan orientasi dan posisi sesuai acuan. Taskbar tetap terlihat.
- 2026-12-19 — #029 menambahkan AppBar ABE_LEFT, mutex `BloomSingleInstance`, taskbar lease dan marker Tauri-compatible, watchdog sebelum renderer, recovery normal/force-kill, serta fallback untuk mode/edge/display/monitor yang belum didukung. Check/Clippy/test PASS; smoke Windows fixed-left pada APPDATA sementara mengonfirmasi normal close dan force-kill memulihkan taskbar visible ke bounds awal. Mode smart/peek dan multi-monitor tetap fallback.
