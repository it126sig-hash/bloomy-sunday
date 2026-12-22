# Inventaris Kode Bloom untuk Migrasi Slint

> **Tanggal Inventaris:** 2026-12-12  
> **Versi Basis Kode:** `v0.5.5` (Tauri v2 + Rust + React 19/TypeScript)  
> **Rujukan Rencana Migrasi:** [slint-migration-plan.md](./slint-migration-plan.md)  
> **Aturan Agen:** Wajib dibaca sebelum eksplorasi, perencanaan, atau implementasi apa pun (baik pemeliharaan Tauri maupun migrasi Slint).

---

## Migrasi desktop Ethra [#048](./2026-12-22-048-rust-slint-cutover.md), 2026-12-22

- Workspace Rust memiliki lima crate termasuk `crates/ethra-updater`. Versi saat audit `0.1.0`. `scripts/set-ethra-version.ps1` menyinkronkan manifest dan lockfile secara offline. `scripts/build-slint-installer.ps1` memeriksa artefak Cargo kedua executable.
- `crates/ethra-updater/src/lib.rs` menangani kanal dan autentikasi paket. `src/bin/ethra-update.rs` di crate itu menyediakan `sign`, `verify` dan `verify-channel`. Integrasi melalui `crates/ethra-app/src/{settings_updates,updates}.rs`, `ui/windows/settings.slint` dan `installer/bloom-slint.nsi`.
- CI menjalankan pemeriksaan desktop Rust bersama jalur lama. `.github/workflows/slint-installer.yml` menyediakan kandidat manual. `scripts/test-slint-installer.ps1` hanya untuk runner Windows GitHub sementara. Lihat [checklist](../RELEASE_CHECKLIST.md#desktop-candidate-preparation-048) untuk variabel, secret dan batas validasi.
- QA lokal A–D lulus 247 tes. Publikasi dan verifikasi N−1 belum terpenuhi. Pertahankan Tauri serta React desktop sampai fase E lulus. `website/` dikecualikan dari seluruh penghapusan.

## Dock Slint dan Win+D — [#043](./2026-12-21-043-dock.md), 2026-12-21

- `crates/ethra-app/src/dock/menu.rs` menangani menu native aplikasi dan latar. `launcher.rs` menerima permintaan Settings dan Quit. `dock.rs` dan `dock_model.rs` mengelola urutan ikon dari `ui/windows/dock.slint`.
- `crates/ethra-core/src/dock.rs`, `crates/ethra-win32/src/dock_windows.rs` dan `icon.rs` menangani identitas Chrome dan PWA. Guard di `window.rs` dipakai oleh dock dan notch.
- `crates/ethra-app/src/dock/quick_panel/holidays.rs` memasok kalender lokal. `quick_panel.rs` dan `ui/windows/dock-quick-panel.slint` menghubungkan panel ke `crates/ethra-win32/src/dock_quick_system.rs` melalui QuickCommand dan QuickSnapshot. Tidak ada kontrak Tauri atau key baru.

## Notch Slint — [#042](./2026-12-21-042-notch.md), 2026-12-21

| Lokasi | Tanggung jawab |
|---|---|
| `crates/ethra-app/src/` | `notch.rs` mengelola jendela dan animasi. `notch_preview.rs` memilih pesan terbaru, `notch_power.rs` memantau daya dan `notch_levels.rs` menyinkronkan slider. |
| `crates/ethra-win32/src/` | `lib.rs` mengekspor `notch_devices.rs` untuk USB dan Bluetooth. `audio.rs` dan `brightness.rs` menyediakan fungsi baca/tulis dengan hasil aktual. |
| `ui/` | `windows/notch.slint` menampilkan pratinjau. `panels/notification_panel.slint` membatasi isi kartu dan `panels/control_panel.slint` menangani input slider. |

## Systray Slint #047 (2026-12-22)

Di `ui/windows/dock.slint`, klik kanan tombol memanggil `open-native-tray`. Adapter `crates/ethra-app/src/dock/quick_panel.rs` meneruskannya ke worker `dock/quick_panel/tray.rs` dengan COM MTA aktif. `crates/ethra-win32/src/tray.rs` menangani tampilan dan penutupan panel Windows serta pemeriksaan ulang panel kosong. Ukuran ikon Ethra berada di TrayTile pada `ui/windows/dock-quick-panel.slint`.

## Dock dan overlay Slint #046 (2026-12-22)

- `ui/windows/app.slint` mendaftarkan `dock-menu.slint`. Menu memakai `crates/ethra-app/src/dock/menu.rs`, sedangkan `dock.slint` dan `dock.rs` menangani fokus dan animasi.
- `dock/quick_panel.rs` dan `dock/quick_panel/tray.rs` meneruskan pemulihan ke worker. `ethra-win32/src/tray.rs` mengatur menu asli aplikasi. `ethra-win32/src/{icon,dock_windows}.rs` menyediakan ikon Chrome untuk dock dan `ethra-overlay/src/bridge/alttab/loader.rs`.

## 1. Ringkasan Metrik Codebase

| Kategori | Jumlah | Keterangan |
|---|---:|---|
| File Rust Backend (`src-tauri/src/*.rs`) | 16 file | Total ~17.552 baris; 54 unit test (`#[test]`) |
| File Frontend (`src/**/*.{ts,tsx,css}`) | 60 file | 4 entry window + komponen + hooks + settings + icons |
| Asset Font & SVG lokal | 15 file | 1 font WOFF2 frontend + 11 SF SVG + `react.svg` + font TTF dan lisensi OFL untuk PoC Slint |
| Ikon `lucide-react` terpakai | 115 ikon | Perlu diekspor sebagai SVG lokal untuk Slint (`ui/assets/icons/`) |
| `#[tauri::command]` terdaftar | 133 command | Tersebar di 7 file Rust, didaftarkan di `main.rs` |
| Event `app.emit` / `listen` | 35+ event | Dipetakan ke strongly-typed `enum ShellEvent` di `ethra-core` |
| Key Settings (`bloom-*`) | 87 key | Tersimpan sebagai flat string JSON di `%APPDATA%/bloom/settings.json` (lihat `SETTINGS.md`) |
| WebView Windows | 4 window | `main` (Notch), `dock`, `overlay`, `settings` |

### 1.1 Workspace Slint yang Sudah Ada (snapshot 2026-12-14; pembaruan Overlay 2026-12-15)

**Ethra #040:** installer Slint memakai nama Ethra. `crates/ethra-app/ethra.manifest`, `installer/ethra-identity.xml` dan skrip registrasi menghubungkan launcher dan Notch ke paket identitas eksternal dengan capability listener notifikasi. `scripts/build-ethra-identity.ps1` membuat dan menandatangani paket itu untuk NSIS.

Roadmap migrasi memakai crate target `ethra-*` yang sudah dibuat di Cargo workspace. Status migrasi saat inventaris ini diperbarui masih parsial; data berikut melengkapi peta kode Tauri legacy di bawah.

**Installer Slint #039:** `installer/bloom-slint.nsi` memasang `ethra-app.exe` dan `ethra-overlay.exe`. Shortcut Bloom memanggil launcher di `crates/ethra-app/src/launcher.rs`, yang mengelola worker Dock, Notch, Overlay dan Settings. Worker menerima shutdown melalui EOF dari launcher menggunakan `ethra_core::managed_process`. Build release kedua executable memakai Windows GUI subsystem.

**Renderer Overlay #011 (2026-12-17):** kandidat `092dd4a` dan default produksi `9e940ca` mengaktifkan FemtoVG-WGPU/Direct3D pada `crates/ethra-overlay/src/main.rs`, dengan dependency pada `crates/ethra-overlay/Cargo.toml`/`Cargo.lock`. Tanpa env override, inisialisasi WGPU yang gagal fallback ke software; `ETHRA_OVERLAY_RENDERER=software` atau `femtovg-wgpu` tetap memilih renderer secara eksplisit. User mengonfirmasi edge/search/menu PASS dan animasi dev hybrid WGPU lebih halus, tanpa laporan masalah transparansi. Check/Clippy Overlay seluruh target, build debug/release dan QA ulang PASS; exact DWM present-rate belum diukur dan gate #003 tetap PENDING_MANUAL. Pembaruan ini melengkapi hasil software-renderer di bawah.

**Pembaruan Overlay #011 (2026-12-15; finalisasi 2026-12-17):** `crates/ethra-overlay/src/bridge/alttab/loader.rs` menambah satu worker latest-request untuk enumerasi window dan ikon native, dengan generation cancellation dan join saat shutdown; `bridge/alttab.rs` menyimpan row/Image untuk pencarian tanpa ekstraksi ulang. `ethra-win32/src/mouse.rs` memakai timer dwell pada thread hook dan cache geometri; `bridge/mod.rs`, native keyboard hook dan `ui/panels/alttab.slint` mengoordinasikan fokus pencarian, pemulihan foreground serta gesture menu klik kanan. `--perf-smoke` kini memakai daftar aplikasi nyata; QA workspace 131 tes/check/Clippy dan Tauri check PASS. Profil software release 30 detik pada `cc23e3a`, sembilan row window nyata, mencatat 63–65 Slint render fps dan maximum UI timer gap 76.84 ms (bukan waktu frame DWM). Manual edge/search/menu dan kelancaran WGPU kini PASS oleh user; exact cadence DWM belum diukur. Gate #003 tetap PENDING_MANUAL untuk smoke native/lifecycle yang lebih luas. Kontrak settings/IPC/event tidak berubah.

| Area | File saat ini | Cakupan yang ditemukan | Gap untuk Fase 0–3 |
|---|---|---|---|
| Workspace | `Cargo.toml`, `crates/ethra-core/Cargo.toml`, `crates/ethra-win32/Cargo.toml`, `crates/ethra-overlay/Cargo.toml`, `crates/ethra-app/Cargo.toml` | Slint dipin ke `=1.19.1`; members mencakup `ethra-app`; `src-tauri` dikecualikan; fitur WNet, Registry dan UI Accessibility tersedia. `ethra-core` menyediakan `ShellEvent`, EventSink/WindowController contracts dan settings store; `ethra-app` menghost Settings Slint mandiri. | Host utama masih Tauri/React; cutover empat window belum dilakukan |
| Core | `crates/ethra-core/src/{alttab,audio,diagnostics,dock_extras,events,settings,shelf,tray,types,updater,wifi,window}.rs` | Model Alt+Tab/audio termasuk `AudioSessionInfo`; `DockExtra`/`CustomFolder` DTO, parser folder/enabled IDs dan helper label drive (4 tes; konstanta tipe drive mempertahankan coupling semantik kecil); DTO `TrayApp` (`name`, `path`, `tray_ids`, `window_handles`) dengan JSON serialization tests dan compatibility re-export dari Tauri; `WifiStatus`, DTO `WifiNetwork`/`WifiNetworkList`, `ShelfPreview`, `ScreenRect`, `AppInfo`, `VirtualDesktopInfo`, `DisplayControlState`, updater result/state/policy, dan generic arbitrary-JSON `SettingsDocument`; raw string-map `RawSettings` dengan OS file lock lintas proses; `ShellEvent` typed untuk 40 event; DTO `MediaSessionItem`; kontrak `EventSink`/`WindowController` | Typed coverage penuh 87 setting belum ada |
| Win32 | `crates/ethra-win32/src/{alttab,appbar,audio,bluetooth,brightness,dock_extras,icon,mouse,notifications,peek,radio,shelf,shelf_preview,taskbar,thumbnail,tray,wifi,window,window_controller}.rs`; `crates/ethra-win32/Cargo.toml` | Sebagian Alt+Tab, audio per-app multi-endpoint (enumeration, volume, mute), brightness writer WMI internal dan DXVA2/DDC/CI physical monitor, PrintWindow/GDI HWND thumbnail capture dengan RAII handles, icon raw-RGBA, helper `hbitmap_to_rgba`, mouse, peek, monitor/work-area helper, `WindowController` via HWND, AppBar RAII, taskbar lease/marker/watchdog untuk Dock fixed-left satu monitor, layanan Notifications, Wi-Fi/Bluetooth, Shelf preview/OLE, Dock Extras listing/open/eject, serta tray Registry/window discovery, enumeration, TrayHost exposure/activation UIA dan native context-menu interaction; fitur WNet, Registry, UI Accessibility dan `Win32_System_Wmi` digunakan | Legacy taskbar visibility service Tauri dan area roadmap lain belum seluruhnya dipindahkan; runtime smoke audio multi-device, brightness internal/eksternal dan thumbnail Windows masih pending |
| Notch Slint | `crates/ethra-app/src/notch.rs`, `crates/ethra-win32/src/{appbar,shelf,media,notifications,weather,system_metrics}.rs`, `ui/windows/notch.slint`, `ui/panels/{calendar_panel,control_panel,media_widget,notification_panel,shelf_panel}.slint`, `ui/assets/icons/*` | Standalone `--notch` memuat kalender/todo/cuaca, media/FFT, notifikasi, Shelf, system metrics, kontrol panel, clipboard, dan AppBar RAII; paritas penuh dengan Bloom top panel. | Selesai (#021); integrasi penuh dengan `ethra-win32` dan `ui/panels/` modular. |
| Overlay Slint | `crates/ethra-overlay/{build.rs,src/main.rs,src/models.rs,src/bridge/*}`; `ui/windows/overlay.slint`; `ui/panels/{alttab,controls_osd,edge_surface,screen_corners,splash}.slint` | Sidecar Overlay memuat OSD, mixer per-app dengan icon RGBA/controls, Alt+Tab (search/filter, same-app, pinned, context menu, peek/thumbnail), screen corners, splash, click-through sync dan owned keyboard/mouse hooks. Tauri menghentikan dan menunggu sidecar pada tray/command Quit/Restart, console-control, window close dan Exit fallback (#005 D4). | Smoke visual/interaksi dan lifecycle/native Windows dikonfirmasi PASS user 2026-12-17 (#003); exact DWM present-rate belum diukur (#004) |
| Dock Slint (#028–#030, #032) | `crates/ethra-app/src/{main,dock,dock_model}.rs`; `ui/windows/{app,dock}.slint`; `crates/ethra-core/src/dock.rs`; `crates/ethra-win32/src/{dock_windows,appbar,taskbar,window}.rs` | `ethra-app --dock` menampilkan pin kompatibel Tauri dan window HWND live sebagai rail vertikal di tepi kiri; fokus/launch dan pin persistence. Pada satu monitor dengan `enabled=true`, `fixed`, `left`, `primary`, Dock menempel ke tepi monitor dan meminta sisa ruang AppBar ABE_LEFT setelah takeover taskbar. Slider `bloom-dock-width` mengubah lebar 40–64 px logis (awal 48) tanpa restart. Marker `taskbar_hidden.flag` kompatibel dengan Tauri; normal close dan watchdog force-kill memulihkan state/posisi sebelum marker dihapus. `--taskbar-watchdog <pid> <marker>` dispatch sebelum renderer. Mutex `BloomSingleInstance` mencegah dua host mengambil taskbar bersamaan. | Smart/peek, edge lain, multi-monitor, minimize/cycle, browser profile/PWA launch, reorder, dan extras belum dimigrasikan |
| Panel sistem Dock Slint (#035–#036) | `ui/windows/{app,dock,dock-quick-panel,dock-quick-icons}.slint`, `crates/ethra-app/src/{dock,dock/preview,dock/quick_panel,notch}.rs`, `crates/ethra-win32/src/{lib,dock_quick_system,power_plans}.rs` | Tab Wi-Fi, Bluetooth, baterai, Control Center, dan kalender memakai callback Slint serta worker Windows. Jam menampilkan `DD/MM` dan membuka kalender dengan waktu lokal. Lonceng memanggil Notification Center Windows. Panel memakai ikon vektor serta kontur dan animasi dari tombol rail. | Smoke Windows memverifikasi startup Dock dan pembacaan status perangkat. Klik langsung dan aksi perubahan pengaturan masih perlu diuji. |
| System Tray Dock Slint (#037) | `ui/windows/{dock,dock-quick-panel}.slint`, `crates/ethra-app/src/{dock,dock/quick_panel,dock/quick_panel/tray}.rs`, `crates/ethra-win32/src/tray.rs` | Tab 5 dibuka dari panah rail dan menampilkan grid lima kolom. Worker memasok ikon native serta memakai UI Automation untuk aktivasi/menu. Lonceng menunda `Win+N` dari callback Slint dan membatasi panggilan berulang selama 450 ms. | Fixture WGPU dengan 22 entri contoh dan enumerasi baca-saja atas 22 ikon Windows lulus. Aktivasi, menu, dan lonceng belum diuji langsung. |
| Preview Dock Slint (#031–#032) | `crates/ethra-app/src/{dock,dock/preview,main}.rs`, `crates/ethra-win32/src/thumbnail.rs`, `ui/windows/{app,dock,dock-preview}.slint` | Worker mengambil gambar RGBA per HWND. Window panel menyatu secara visual dengan sisi kanan Dock melalui animasi morph dari ikon dan menampilkan kartu dengan judul, ikon cadangan dan aksi klik untuk HWND terkait. | Render dua kartu terverifikasi terpisah. Aktivasi nyata, hover cepat, scroll langsung dan variasi DPI tertunda |
| Host aktif | `src-tauri/src/main.rs`, `src-tauri/src/commands.rs`; `crates/ethra-app/src/{main,settings,dock}.rs` | Tauri/React tetap jalur produksi dan meluncurkan sidecar `ethra-overlay`; shutdown sidecar diaudit pada semua jalur. `ethra-app --settings`, `--notch`, dan `--dock` berjalan mandiri; Dock dapat mengambil alih taskbar pada fixed-left satu monitor dengan mutex, marker, watchdog dan restore. | Belum ada cutover penuh dari Tauri; Dock smart/peek, multi-monitor dan parity fitur 5A–5D masih tersisa |
| Settings | `src/Settings.tsx`, `src/settings/*`, `SETTINGS.md`; `ui/windows/settings.slint`, `ui/components/settings_controls.slint`, `ui/theme/tokens.slint`; `crates/ethra-app/src/settings.rs`, `crates/ethra-core/src/settings.rs` | React tetap jalur Settings Tauri; Slint punya enam tab dan catalog data-driven (71 documented editable settings), canonical `%APPDATA%/bloom/settings.json`/OS file lock, unknown/nested values preservation, external reload, reset/import/export, native autostart/About action, dan light/dark/custom/adaptive palette. Values tetap string dan tidak ada key baru. | Manual Windows smoke (interaksi tiap tab, import/export, autostart, tray hide/show, theme appearance) belum dilakukan |

**Status gate:** Fase D software backend telah lulus independent Explorer/QA; D17 memasang console-control/Exit cleanup dan #005 D4 menghentikan sidecar `ethra-overlay` pada seluruh jalur quit/restart/window close/exit yang diaudit. D14–D16 juga memindahkan tray, audio per-app, brightness dan thumbnail domain ke `ethra-win32`; D17 workspace/Tauri QA lulus dengan 7 warning Clippy Tauri pre-existing. #005 menyelesaikan Settings Slint enam tab, bridge file kanonis, import/export/reset/reload, autostart/About, dan tema light/dark/custom/adaptive; Overlay sidecar mencakup OSD, mixer RGBA, Alt+Tab, hooks dan click-through sync. QA independen software #005 PASS; user mengonfirmasi smoke Windows untuk Overlay, lifecycle/taskbar-AppBar, tray dan domain native PASS pada 2026-12-17, sehingga #003 selesai. Exact DWM present-rate belum diukur dan tetap pada polish #004; Tauri/React tetap host produksi. Package Slint memakai prefix `ethra-*`; key/path settings tetap `bloom-*` dan `%APPDATA%/bloom`.

---

## 2. Inventaris Backend Rust (`src-tauri/src/`)

Setiap file dipetakan ke target crate Workspace Slint (`ethra-core`, `ethra-win32`, `ethra-app`) dan fase migrasi di [slint-migration-plan.md](./slint-migration-plan.md).

| File | Baris | Ref Tauri | Unit Test | Tanggung Jawab Utama | Target Crate Slint | Fase Migrasi |
|---|---:|---:|---:|---|---|---|
| `src-tauri/src/types.rs` | 125 | 0 | 0 | DTO & struct bersama; `MediaSessionItem`, `AudioSessionInfo`, `WifiStatus`, `IntRect`, `AppInfo`, dan `VirtualDesktopInfo` memakai tipe kanonis `ethra-core` lewat re-export; DTO Tauri/Win32 tersisa masih di sini | `ethra-core` | Fase 1 |
| `src-tauri/src/diagnostics.rs` | 112 | 0 | 1 | Wrapper logging/diagnostik; implementasi logger dan rotasi kini di `ethra-core/src/diagnostics.rs` | `ethra-core` | Fase 1 |
| `src-tauri/src/shelf_preview.rs` | 25 | 0 | 0 | Adapter ke generator `ethra_win32::shelf_preview`; mempertahankan `ShelfPreview` core dan konversi RGBA menjadi PNG data URI untuk Tauri | DTO `ethra-core::shelf`; generator `ethra-win32::shelf_preview` | Fase 1 → 4 |
| `src-tauri/src/tray.rs` | 856 | 0 | 2 | `TrayApp` di-re-export dari `ethra-core`; discovery/enumeration dan tray activation/context menu didelegasikan ke `ethra-win32::tray`; Tauri `TrayHost` memasok state, rect, process/name resolver dan callback pemulihan taskbar | `ethra-core::tray`; adapter ke `ethra-win32::tray` | Fase 1 → 5C |
| `src-tauri/src/state.rs` | 110 | 2 | 0 | State host Tauri/Win32: lifecycle/AppBar/taskbar atomics, rects/cache/locks, single-instance & monitor handles; memiliki singleton `Arc<DisplayControlState>` untuk brightness/volume/timestamp domain state. | Tauri adapter + `ethra-core` | Fase 1 |
| `src-tauri/src/shelf.rs` | 261 | 5 | 0 | Adapter EventSink dari service OLE Shelf; owner TLS main-STA mengelola registrasi awal/tertunda dan stop sebelum teardown. Timeout dispatch dibatasi 3 detik dan callback yang sudah dijadwalkan tidak dibatalkan; Exit fallback mencoba stop ulang. | Adapter Tauri + `ethra-win32::shelf` | Fase 1 → 4 |
| `src-tauri/src/utils.rs` | 1.722 | 6 | 11 | Adapter path/migrasi/cache/watcher `settings.json`; IO map generic JSON memakai `ethra-core`; utility capture thumbnail mendelegasikan ke `ethra-win32::thumbnail` dengan caller/cache tetap kompatibel; juga path `pinned_apps.json`, helper monitor/DPI, WIC icon extraction & caching (terpisah dari thumbnail capture) | Tauri adapter + `ethra-core` (settings IO) + `ethra-win32` (thumbnail/icon/monitor) | Fase 1 |
| `src-tauri/src/dock_extras.rs` | 48 | 8 | 0 | Compatibility re-export DTO/helper core; command Tauri tipis mendelegasikan listing/ikon/open/eject ke `ethra_win32::dock_extras` | `ethra-core` DTO/helper + `ethra-win32::dock_extras` service | Fase 1 → 5C |
| `src-tauri/src/notifications.rs` | 113 | 11 | 1 | Adapter command Tauri ke `ethra_win32::notifications::WindowsNotificationService`; EventSink mempertahankan nama/payload event lama | Adapter `ethra-win32::notifications` + `ethra-core` DTO | Fase 1 → 4 |
| `src-tauri/src/wifi.rs` | 135 | 14 | 0 | Adapter enam command Wi-Fi, EventSink Tauri, owner watcher singleton, dan wrapper SSID/IP untuk `get_wifi_status` | `ethra-core` DTO + `ethra-win32::wifi` | Fase 1 → 5D |
| `src-tauri/src/bluetooth.rs` | 94 | 14 | 0 | Adapter enam command Bluetooth ke singleton `ethra-win32::bluetooth::BluetoothService`; EventSink AppHandle meneruskan nama dan payload raw, setup memulai watcher dan mencatat kegagalan; `BtDevice` dire-export pada path lama | Adapter Tauri ke `ethra-win32::bluetooth` | Fase 1 → 5D |
| `src-tauri/src/updater.rs` | 330 | 16 | 0 | Adapter plugin updater: manifest request, persisted file IO, command/event/startup orchestration dan install; before-exit menghentikan watcher Bluetooth, Wi-Fi dan Notifications sebelum updater keluar | Tauri adapter + `ethra-core` | Fase 1 → 2/6 |
| `src-tauri/src/main.rs` | 607 | 26 | 0 | Entrypoint, single-instance mutex/event, `--taskbar-watchdog`, crash recovery marker, tray menu, window setup, initializes `tauri-plugin-drag` used by Shelf drag-out; `CONSOLE_APP_HANDLE` (`OnceLock<AppHandle>`) memberi console-control handler akses untuk melepas AppBar; console/tray/Exit menghentikan watchers dan membersihkan taskbar/AppBar, dengan shutdown flag disetel pada console dan Exit | `ethra-app/src/main.rs` | Fase 0 → 1 |
| `src-tauri/src/services.rs` | 5.192 | 87 | 6 | Long-lived workers & hooks: `WH_KEYBOARD_LL` (Alt+Tab, Win+1..9, volume/brightness keys), `WH_MOUSE_LL` (click-through, edge hover, outside-click), `SetWinEventHook`, AppBar, taskbar hide/restore, WASAPI audio + FFT visualizer (`rustfft`), SMTC media, brightness worker adapter/lifecycle (WMI internal dan DXVA2/DDC/CI writer di `ethra-win32::brightness`), DWM thumbnail capture, system accent watcher | Tauri adapter + `ethra-win32` per domain | Fase 1 |
| `src-tauri/src/commands.rs` | 6.299 | 241 | 15 | Permukaan IPC utama (~107 command) + banyak logika Win32 (app launch, icon, audio sessions, power presets, virtual desktop, monitor/AppBar sync, autostart registry); `capture_window_thumbnail` tetap menjadi command caller untuk utility cache-compatible yang mendelegasikan ke `ethra-win32::thumbnail`; radio get/set mendelegasikan ke `ethra-win32::radio`; helper Quit/Restart menghentikan Bluetooth/Wi-Fi/Notifications watcher | Pisah: logika Win32 → `ethra-win32`, adapter UI → `ethra-app/src/bridge/*` | Fase 1 → 5 |
| `src-tauri/src/lib.rs` | 1 | 0 | 0 | Stub kosong | Dihapus di workspace baru | Fase 7 |

---

## 3. Inventaris Frontend (`src/` & Root Entrypoints)

Dikelompokkan berdasarkan 4 window UI sesuai urutan prioritas migrasi di [slint-migration-plan.md](./slint-migration-plan.md).

### 3.1 Prioritas #1 — Window `settings` (Fase 2)

| File | Baris | Peran | Target Slint |
|---|---:|---|---|
| `settings.html` | — | HTML entry window `settings` | Dihapus (diganti `ui/windows/settings.slint`) |
| `src/Settings.tsx` | 321 | Shell window Settings, navigasi 6 tab, announcement banner, Mica | `ui/windows/settings.slint` + `bridge/settings.rs` |
| `src/Settings.css` | 1.001 | Styling Settings | `ui/theme/tokens.slint` + `ui/components/*` |
| `src/settings/useSettings.ts` | 1.245 | State seluruh 87 key `bloom-*`, import/export/reset, autostart, update | `bridge/settings.rs` + `ethra-core` |
| `src/settings/GeneralTab.tsx` | 101 | Tab General (autostart, scale, bahasa/format, backup) | `ui/panels/settings_general.slint` |
| `src/settings/AppearanceTab.tsx` | 583 | Tab Appearance (tema, accent, opacity, blur/brightness/saturation, corners) | `ui/panels/settings_appearance.slint` |
| `src/settings/NotchTab.tsx` | 343 | Tab Notch (mode, posisi, display, hover/edge, calendar, weather, media, shelf) | `ui/panels/settings_notch.slint` |
| `src/settings/DockTab.tsx` | 534 | Tab Dock (mode, posisi, display, extras, preview, browser profile, Win+1..9) | `ui/panels/settings_dock.slint` |
| `src/settings/OverlaysTab.tsx` | 98 | Tab Overlays (Volume/Brightness OSD, edge trigger, Alt+Tab) | `ui/panels/settings_overlays.slint` |
| `src/settings/AboutTab.tsx` | 128 | Tab About (versi, cek/install update, tautan) | `ui/panels/settings_about.slint` |
| `src/settings/SettingRow.tsx` | 30 | Komponen baris setting reusable | `ui/components/setting_row.slint` |
| `src/settings/types.ts` | 24 | Tipe tab & state settings | `ethra-core` |
| `src/settings/index.ts` | 9 | Barrel exports | — |

### 3.2 Prioritas #2 — Window `overlay` (Fase 3)

| File | Baris | Peran | Target Slint |
|---|---:|---|---|
| `overlay.html` | — | HTML entry window `overlay` | Dihapus (`ui/windows/overlay.slint`) |
| `src/Overlay.tsx` | 993 | Volume OSD, Brightness OSD, Per-App Volume Mixer (`volume_mixer_rect`), Splash screen | `ui/windows/overlay.slint` + `bridge/overlay.rs` |
| `src/Overlay.css` | 461 | Styling OSD & Volume Mixer | `ui/windows/overlay.slint` |
| `src/components/AltTab.tsx` | 620 | Alt+Tab Switcher (grid window, live DWM thumbnail, cycle/confirm/close) | `ui/panels/alttab.slint` |
| `src/components/AltTab.css` | 401 | Styling Alt+Tab | `ui/panels/alttab.slint` |
| `src/components/EdgeSurface.tsx` | 22 | Indikator tepi layar (edge hover) | `ui/components/edge_surface.slint` |
| `src/components/EdgeSurface.css` | 132 | Styling edge surface | `ui/components/edge_surface.slint` |

### 3.3 Prioritas #3 — Window `main` / Notch & Caelestia Top Panel (Fase 4)

| File | Baris | Peran | Target Slint |
|---|---:|---|---|
| `index.html` + `src/main.tsx` | 8 | Entry window `main` | Dihapus (`ui/windows/notch.slint`) |
| `src/App.tsx` | 1.655 | State Notch/Dynamic Island, Media SMTC + FFT visualizer, Shelf drag-out (`startDrag`: file path, selection, thumbnail/fallback icon, completion/self-drop), Notifications, System Metrics, Splash coordination | `ui/windows/notch.slint` + `bridge/notch.rs` |
| `src/App.css` | 2.774 | Styling Notch / Dynamic Island | `ui/windows/notch.slint` + `ui/panels/*` |
| `src/components/CaelestiaTopPanel.tsx` | 1.549 | Mode Caelestia Top Panel (bar penuh atas, tab panel, kontrol cepat, media, status) | `ui/panels/caelestia_top_panel.slint` |
| `src/components/CaelestiaTopPanel.css` | 3.284 | Styling Caelestia Top Panel | `ui/panels/caelestia_top_panel.slint` |
| `src/components/NotchCalendar.tsx` | 321 | Kalender bulanan + hari libur Indonesia | `ui/panels/calendar_panel.slint` |
| `src/components/ShelfTypeIcon.tsx` | 114 | Ikon berdasarkan tipe file Shelf | `ui/components/shelf_type_icon.slint` |
| `src/utils/indonesiaHolidays.ts` | 139 | Data & logika tanggal merah Indonesia | Port ke `ethra-core/src/indonesia_holidays.rs` |
| `src/hooks/useWeather.ts` | 321 | Fetch cuaca (Open-Meteo, geocoding, ipapi) + cache | Port ke Tokio worker di `ethra-core/src/weather.rs` |

### 3.4 Prioritas #4 — Window `dock` & Quick Panels (Fase 5A–5D)

| File | Baris | Peran | Target Slint |
|---|---:|---|---|
| `dock.html` + `src/dock-main.tsx` | 10 | Entry window `dock` | Dihapus (`ui/windows/dock.slint`) |
| `src/Dock.tsx` | 3.708 | **File terbesar frontend:** Pinned + running apps, grouping browser profile/PWA, context menu, drag-to-reorder (`@dnd-kit`), hover preview, Win+1..9, dock extras, quick panels host | Pecah ke `ui/windows/dock.slint` + `ui/panels/*` + `bridge/dock.rs` (Fase 5A–5D) |
| `src/Dock.css` | 2.008 | Styling Dock | `ui/windows/dock.slint` |
| `src/dockApps.ts` | 131 | Helper identitas aplikasi & grouping browser/profile | Port ke `ethra-core` (dengan unit test dari `scripts/dockApps.test.ts`) |
| `src/dockExtras.ts` | 75 | Helper struktur item dock extras | Port ke `ethra-core` (dengan unit test dari `scripts/dockExtras.test.ts`) |
| `src/components/morph/useHoverMorph.ts` | 105 | Logika animasi hover morph dock | Slint `animate` + state machine (Fase 5B) |
| `src/components/morph/AppHoverPopover.tsx` + `.css` | 157 | Popover preview multi-window + peek/unpeek | `ui/panels/app_hover_popover.slint` (Fase 5B) |
| `src/components/DockSystrayView.tsx` | 147 | Mirror ikon system tray Windows di dock | `ui/panels/dock_systray.slint` (Fase 5C) |
| `src/components/WifiPanel.tsx` | 337 | Panel Wi-Fi (list, scan, connect, disconnect, forget, toggle) | `ui/panels/wifi_panel.slint` (Fase 5D) |
| `src/components/BluetoothPanel.tsx` | 397 | Panel Bluetooth (list, discovery, pair, connect, unpair, toggle) | `ui/panels/bluetooth_panel.slint` (Fase 5D) |
| `src/components/ControlCenterPopover.tsx` + `.css` | 829 | Control Center (quick toggles, volume/brightness, virtual desktop, power) | `ui/panels/control_center.slint` (Fase 5D) |
| `src/components/PowerPresetsPopover.tsx` | 144 | Switcher power plan Windows | `ui/panels/power_presets.slint` (Fase 5D) |
| `src/components/QuickPanel.css` | 336 | Styling bersama Wi-Fi/Bluetooth/Power popovers | `ui/theme/tokens.slint` |

### 3.5 Shared Frontend (Theme, Hooks, Icons)

| File | Baris | Peran | Target Slint |
|---|---:|---|---|
| `src/theme.ts` | 431 | Token tema (dark/light, accent Windows, opacity, brightness, saturation, CSS vars) | `ui/theme/tokens.slint` + `ethra-core` (Fase 2) |
| `src/hooks/useSettingsSync.ts` | 71 | Listener `settings-changed` / `settings-external-changed`, normalisasi string → bool/num | Diganti `EventBus` → `ShellEvent::SettingsChanged` |
| `src/hooks/settingsMirror.ts` | 41 | Mirror `localStorage` ↔ `settings.json` | Tidak perlu di Slint (langsung baca `ethra-core` cache) |
| `src/hooks/useAnnouncement.ts` | 113 | Fetch pengumuman dari `bloom.sehaz.space` / GitHub raw | Port ke Tokio worker di `ethra-core/src/announcement.rs` |
| `src/hooks/useTrailingThrottle.ts` | 45 | Helper throttle event UI | Rust timer / debounce di `bridge/` |
| `src/updater.ts` | 6 | Helper tipe updater frontend | `ethra-core/src/updater.rs` |
| `src/icons/*.tsx` (12 file) + `src/icons/sf/*.svg` (11 file) | ~125 | Wrapper React untuk 11 ikon SF SVG + `GithubIcon` | Salin langsung SVG ke `ui/assets/icons/` |
| `src/assets/fonts/syne-800.woff2` | — | Font judul/jam (`Syne ExtraBold`) | Konversi ke `.ttf` → `ui/assets/fonts/Syne-ExtraBold.ttf` |

---

## 4. Inventaris Kontrak IPC (`#[tauri::command]` — 133 Command)

Di arsitektur Slint, seluruh command ini berubah menjadi panggilan fungsi Rust langsung dari `crates/ethra-app/src/bridge/*.rs` ke `ethra-core` / `ethra-win32`.

| Domain | Sumber File | Jml | Daftar Command |
|---|---|---:|---|
| **Window, Hit-Test & AppBar** | `commands.rs` | 19 | `set_menu_open`, `set_controls_overlay_visible`, `set_dock_hovered`, `set_notch_hovered`, `set_notch_visible`, `update_dock_rect`, `update_notch_rect`, `set_notch_open`, `set_window_height`, `resize_settings_window`, `set_ignore_cursor_events`, `init_dock`, `toggle_dock`, `sync_appbar`, `change_dock_mode`, `change_notch_mode`, `open_settings_window`, `close_settings_window`, `hide_overlay`, `set_splash_fullscreen`, `sync_overlay_position` *(21 cmd termasuk overlay/settings)* |
| **Dock, Apps, Icons & Windows** | `commands.rs` | 18 | `open_app`, `launch_new_instance`, `get_active_windows`, `focus_window`, `focus_app_windows`, `peek_window`, `unpeek_window`, `get_app_icon`, `save_pinned_apps`, `load_pinned_apps`, `clear_icon_cache`, `set_custom_icon`, `remove_custom_icon`, `get_custom_icons`, `get_installed_apps`, `close_window`, `force_close_window`, `capture_window_thumbnail` |
| **Alt+Tab & Virtual Desktop** | `commands.rs` | 7 | `get_alttab_windows`, `switch_to_window`, `set_alttab_active`, `get_virtual_desktops`, `switch_virtual_desktop`, `get_foreground_window_info`, `get_foreground_app_name` |
| **Media, Volume & Audio Mixer** | `commands.rs` | 16 | `media_play_pause`, `media_next`, `media_previous`, `media_seek`, `select_media_source`, `open_media_source_app`, `get_volume`, `get_volume_state`, `set_volume`, `get_audio_sessions`, `set_app_volume`, `set_app_mute`, `set_volume_mixer_rect`, `clear_volume_mixer_rect`, `hide_native_osd`, `open_sound_settings` |
| **Brightness, Power & Metrics** | `commands.rs` | 12 | `get_brightness`, `set_brightness`, `get_system_power_status`, `get_battery_saver_state`, `open_battery_saver_settings`, `get_power_presets`, `set_power_preset`, `system_power_action`, `get_cpu_usage`, `get_ram_usage`, `get_disk_space`, `get_network_speed` |
| **Settings, Theme, Lifecycle & Autostart** | `commands.rs` | 13 | `save_setting`, `load_settings`, `settings_file_readable`, `export_settings_to_file`, `import_settings_from_file`, `reset_settings`, `get_available_monitors`, `get_windows_accent_color`, `get_system_accent_color`, `is_autostart_enabled`, `set_autostart`, `quit_bloom`, `restart_bloom` |
| **System Tray & Shell Shortcuts** | `commands.rs` | 12 | `get_tray_apps`, `show_tray_context_menu`, `activate_tray_icon`, `open_system_action`, `open_control_panel`, `open_this_pc`, `open_shell_folder`, `open_wifi_settings`, `open_bluetooth_settings`, `open_airplane_mode_settings`, `open_notification_center`, `open_quick_settings`, `open_system_tray` *(13 cmd)* |
| **Quick Radio Toggles (Commands)** | `commands.rs` | 6 | `get_wifi_status`, `set_wifi_state`, `wifi_toggle`, `get_bluetooth_state`, `set_bluetooth_state`, `bluetooth_toggle` |
| **Shelf** | `commands.rs` | 5 | `setup_shelf_drop`, `shelf_thumbnail`, `shelf_open`, `shelf_prune`, `shelf_drag_icon` |
| **Wi-Fi Panel** | `wifi.rs` | 6 | `wifi_list_networks`, `wifi_scan`, `wifi_connect`, `wifi_disconnect`, `wifi_forget`, `wifi_open_settings` |
| **Bluetooth Panel** | `bluetooth.rs` | 6 | `bluetooth_list_devices`, `bluetooth_set_connected`, `bluetooth_discovery`, `bluetooth_pair`, `bluetooth_pairing_respond`, `bluetooth_unpair` |
| **Notifications** | `notifications.rs` | 6 | `windows_notification_access_status`, `request_windows_notification_access`, `get_windows_notifications`, `clear_windows_notifications`, `remove_windows_notification`, `open_windows_notification_app` |
| **Dock Extras** | `dock_extras.rs` | 3 | `get_dock_extras`, `open_dock_extra`, `eject_dock_extra` |
| **Updater** | `updater.rs` | 3 | `check_for_updates`, `install_update`, `get_update_state` |

---

## 5. Inventaris Event Bus (`app.emit` ↔ `listen` → `ShellEvent`)

Seluruh event string di bawah akan dipetakan ke `enum ShellEvent` di `crates/ethra-core` dan didistribusikan lewat `EventSink` → `slint::invoke_from_event_loop(...)`.

| Domain | Event Name | Pengirim (Rust) | Pendengar (Frontend) |
|---|---|---|---|
| **Settings & Theme** | `settings-changed`, `settings-external-changed`, `system-accent-changed` | `commands.rs`, `services.rs`, `utils.rs` | `useSettingsSync.ts`, `theme.ts`, `useSettings.ts`, `useWeather.ts` |
| **Notch / Visibility** | `visibility-change`, `notch-overlap`, `notch-edge-hover`, `notch-pointer-left`, `notch-close`, `notch-trigger-click`, `splash-done`, `weather-refresh` | `services.rs`, `commands.rs` | `App.tsx`, `CaelestiaTopPanel.tsx`, `Dock.tsx`, `useWeather.ts` |
| **Dock & Windows** | `windows-changed`, `installed-apps-updated`, `dock-overlap`, `dock-maximized`, `dock-edge-hover`, `dock-pointer-left`, `dock-outside-click`, `dock-win-number` | `services.rs`, `commands.rs` | `Dock.tsx` |
| **Media & Audio/OSD** | `media-update`, `volume-change`, `volume-edge-hover`, `brightness-change`, `brightness-edge-hover` | `services.rs`, `commands.rs` | `App.tsx`, `Overlay.tsx`, `ControlCenterPopover.tsx` |
| **Alt+Tab** | `alt-tab-open`, `alt-tab-cycle`, `alt-tab-confirm`, `alt-tab-close`, `alttab-edge-hover` | `services.rs` | `AltTab.tsx` |
| **Shelf Drag & Drop** | `shelf-drag-enter`, `shelf-drag-leave`, `shelf-drag-drop` | `shelf.rs` | `App.tsx` |
| **Connectivity** | `wifi-changed`, `bluetooth-changed`, `bluetooth-nearby`, `bluetooth-pairing-request` | `wifi.rs`, `bluetooth.rs` | `WifiPanel.tsx`, `BluetoothPanel.tsx`, `App.tsx`, `CaelestiaTopPanel.tsx`, `ControlCenterPopover.tsx`, `Dock.tsx` |
| **Notifications** | `windows-notification-added`, `windows-notification-removed` | `notifications.rs` | `App.tsx` |
| **Updater** | `update-available`, `auto-update-status` | `updater.rs` | `App.tsx`, `Settings.tsx` |

Katalog `ShellEvent` di `crates/ethra-core/src/events.rs` memodelkan 40 event dengan payload raw yang kompatibel, termasuk `splash-done`, `weather-refresh`, dan `dock-win-number`. `crates/ethra-app/src/event_sink.rs` menyediakan adapter `EventSink` → Slint event loop dan router host yang menerima handler terdaftar per nama event; event yang belum terdaftar dicatat oleh fallback PoC. Tes memakai backend Slint headless untuk memverifikasi dispatch pada thread event loop. Producer Alt+Tab keyboard/mouse memakai satu sink menuju dispatcher Overlay; kedua hook dimiliki bridge dan dihentikan setelah event loop dengan `WM_QUIT`, unhook di worker, dan join. `ethra-app` menunggu event loop Winit aktif sebelum mengambil/registrasi HWND controls/overlay, retry terbatas, dan guard membersihkan registry saat setup atau event loop berakhir. `crates/ethra-win32/src/window_controller.rs` mengimplementasikan operasi native; caller tetap perlu menyelaraskan lifetime HWND karena validasi dan pemakaian tidak atomik, serta menjalankan operasi dalam konteks thread/DPI yang tepat.

---

## 6. Dependensi, Konfigurasi, Assets & CI/CD

### 6.1 Dependensi Rust (`src-tauri/Cargo.toml`)
- **Dihapus saat migrasi Slint:** `tauri`, `tauri-build`, `tauri-plugin-opener`, `tauri-plugin-autostart`, `tauri-plugin-clipboard-manager`, `tauri-plugin-updater`, `tauri-plugin-dialog`, `webview2-com`. `src-tauri/Cargo.toml` masih mendeklarasikan `tauri-plugin-drag`, yang diinisialisasi pada `main.rs` dan dipakai oleh `App.tsx startDrag`; jangan hapus sebelum Shelf UI Slint terintegrasi, drag-out native diputuskan, dan smoke Windows lulus.
- **Dipertahankan / Dipindah ke `ethra-core` & `ethra-win32`:** `windows = "0.62"` (dengan 50+ feature Win32/WinRT yang sudah eksplisit), `windows-core = "0.62"`, `windows-collections = "0.3"`, `serde`, `serde_json`, `tokio`, `wmi`, `image`, `zip`, `rustfft`, `window-vibrancy` (dipakai langsung pada `HWND` Slint untuk Mica).
- **Crate baru pengganti (di workspace Slint):** `slint` + `slint-build` (`backend-winit`, `renderer-skia`/`femtovg`, `raw-window-handle-06`), `tray-icon`, `muda`, `rfd`, `arboard`, `reqwest` (`rustls-tls`), `semver`, `open` (atau `ShellExecuteW`).

### 6.2 Dependensi Frontend (`package.json`) & Konfigurasi
- **Seluruh `package.json` root** (React 19, Vite 7, Tailwind CSS v4, Framer Motion, `@dnd-kit/*`, `lucide-react`, `@tauri-apps/*`, termasuk `@crabnebula/tauri-plugin-drag`) beserta `bun.lock` akan dihapus di **Fase 7** setelah cutover Slint selesai; plugin drag masih dipakai oleh Shelf React saat ini.
- **`src-tauri/tauri.conf.json`:** mendefinisikan 4 window (`main` 1920x420, `settings` 620x480 Mica/resizable, `overlay` 1920x1080, `dock` 960x1080), CSP network origins (`api.open-meteo.com`, `geocoding-api.open-meteo.com`, `ipapi.co`, `ip-api.com`, `bloom.sehaz.space`, `raw.githubusercontent.com`), NSIS icon, dan updater endpoint (`https://github.com/it126sig-hash/bloomy-sunday/releases/latest/download/latest.json`).
- **`src-tauri/capabilities/default.json`:** izin window, event, opener, autostart, dialog, drag, clipboard untuk 4 window — tidak lagi dibutuhkan di Slint.

### 6.3 Asset UI yang Perlu Dimigrasikan
- **Font:** `src/assets/fonts/syne-800.woff2` → konversi ke `.ttf` untuk Slint.
- **Ikon SF SVG (`src/icons/sf/*.svg`):** 11 file (`backward.fill`, `forward.fill`, `headphones`, `music.note`, `pause.fill`, `play.fill`, `slider.horizontal.3`, `speaker.slash.fill`, `speaker.wave.1.fill`, `speaker.wave.2.fill`, `speaker.wave.3.fill`).
- **Ikon `lucide-react` (115 ikon terpakai):**
  `Activity`, `AppWindow`, `Archive`, `ArrowLeftToLine`, `ArrowRightToLine`, `Battery`, `BatteryCharging`, `BatteryWarning`, `Bell`, `BellOff`, `Bluetooth`, `BluetoothConnected`, `BluetoothOff`, `Calendar`, `Check`, `ChevronDown`, `ChevronLeft`, `ChevronRight`, `ChevronUp`, `Clock`, `Cloud`, `CloudDrizzle`, `CloudFog`, `CloudLightning`, `CloudRain`, `CloudSnow`, `CloudSun`, `Columns2`, `Contrast`, `Disc`, `Download`, `Droplet`, `Droplets`, `ExternalLink`, `Eye`, `EyeOff`, `File`, `FileArchive`, `FileCode`, `FileDown`, `FileImage`, `FileMusic`, `FileSpreadsheet`, `FileText`, `FileType`, `FileVideoCamera`, `Film`, `Folder`, `FolderOpen`, `FolderPlus`, `Frame`, `Gamepad2`, `Gauge`, `Grid2X2`, `HardDrive`, `Headphones`, `Inbox`, `Info`, `Keyboard`, `Laptop`, `Layers`, `LayoutGrid`, `LayoutPanelLeft`, `Leaf`, `LoaderCircle`, `Lock`, `LogOut`, `MapPin`, `Maximize2`, `Megaphone`, `Minus`, `Monitor`, `Moon`, `Mouse`, `MousePointer`, `Music`, `Palette`, `PanelTop`, `Pause`, `Pin`, `PinOff`, `Play`, `Plus`, `Power`, `Presentation`, `RefreshCw`, `RotateCcw`, `RotateCw`, `Settings`, `SkipBack`, `SkipForward`, `Sliders`, `SlidersHorizontal`, `Smartphone`, `Sparkles`, `Square`, `Sun`, `Thermometer`, `Timer`, `Trash2`, `Type`, `Upload`, `Usb`, `Users`, `Volume2`, `VolumeX`, `Watch`, `Wifi`, `WifiHigh`, `WifiLow`, `WifiOff`, `WifiZero`, `X`, `Zap`.

### 6.4 Scripts, Tests & CI/CD
- **Scripts (`scripts/`):** `bump-version.mjs`, `release.mjs`, `verify-updater.mjs`, `clean-vite-output.mjs`, `ai-issues.mjs`, serta 2 test unit TS (`dockApps.test.ts`, `dockExtras.test.ts`) yang logikanya wajib dipindah ke unit test Rust saat Fase 1/5.
- **CI/CD (`.github/workflows/`):** `ci.yml`, `release.yml`, `codeql.yml`, `ai-triage.yml`, `ai-digest.yml`, `opencode.yml`. Perlu diperbarui di Fase 6 untuk build Cargo workspace Slint & NSIS/cargo-packager.
- **`website/`:** situs statis terpisah (npm), tidak ikut dimigrasikan ke Slint.

---

## 7. Invariant Kritis yang Wajib Dipertahankan Saat Migrasi

1. **Keselamatan Native Taskbar & AppBar:** Setiap jalur exit, restart, panic, atau crash wajib memulihkan native Windows taskbar dan unregister AppBar (`--taskbar-watchdog`, crash marker file, `SHUTTING_DOWN` guard). Sediakan env `BLOOM_DEV_KEEP_TASKBAR=1` saat dev Slint.
2. **Kompatibilitas 100% Data Pengguna:** `%APPDATA%/bloom/settings.json` (87 key `bloom-*`, semua nilai string — lihat `SETTINGS.md`), `pinned_apps.json`, dan custom icons tetap kompatibel tanpa migrasi data destruktif.
3. **Zero Base64 Bottleneck di Slint:** Ikon aplikasi, album art, dan DWM thumbnail pindah dari `data:image/png;base64,...` ke raw RGBA (`slint::SharedPixelBuffer<Rgba8Pixel>`).
4. **Thread Safety:** Slint event loop di main thread; Tokio runtime di background thread; Win32 hooks (`WH_MOUSE_LL`, `WH_KEYBOARD_LL`, `SetWinEventHook`) di dedicated OS thread; semua update UI melewati `EventBus` → `slint::invoke_from_event_loop(...)`.
