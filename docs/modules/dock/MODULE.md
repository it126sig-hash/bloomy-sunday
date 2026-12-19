# Modul Dock

## Status

Dock Slint mandiri kini tersedia melalui `ethra-app --dock` sebagai rail vertikal setinggi monitor utama di tepi kiri. Shell menampilkan pin dari `%APPDATA%/com.sehaz.bloom/pinned_apps.json` dan window aktif native; klik dapat fokus atau meluncurkan aplikasi, serta pin/unpin tersimpan dengan format Tauri. Taskbar Windows tetap terlihat. Belum menjadi pengganti taskbar: AppBar Dock, hide/restore watchdog, klik kedua untuk minimize/siklus multi-window, profile-aware launch, preview/reorder, extras/tray, dan quick panels masih tersisa.

Pengembangan UI Dock yang terisolasi di host Slint terpisah dapat dimulai sebagai pekerjaan eksplorasi, tetapi belum setara dengan Dock mandiri yang dapat mengambil alih taskbar. AppBar, taskbar watchdog/recovery, lifecycle, dan integrasi domain perlu batas kepemilikan serta verification gates eksplisit di host Slint.

## Change Log

- 2026-12-17 — Audit kesiapan Dock dan catat blocker: keputusan no-hybrid belum tercermin konsisten pada strategi/urutan roadmap; Dock Slint belum memiliki bridge/window; gerbang smoke migrasi sebelumnya masih pending.
- 2026-12-19 — #028 membangun `DockWindow`/`--dock`, identitas dan grouping window di core, enumerator HWND/AUMID di Win32, refresh live-data/ikon, fokus/launch dasar, serta simpan pin atomik. Check/Clippy/test workspace PASS; taskbar takeover tetap belum dilakukan.
- 2026-12-19 — #028 Fase F mengubah strip awal horizontal menjadi rail vertikal penuh monitor di tepi kiri; smoke Windows menampilkan orientasi dan posisi sesuai acuan. Taskbar tetap terlihat.
