---
UserFacing: true
RequestFeedback: true
Summary: Plan modular untuk menutup EventBus, WindowController, kompatibilitas settings, dan port backend Slint Fase C-D pada plan #003.
---

# Plan Penyelesaian Fase C dan D — Prasyarat Slint

## 1. Identitas Plan

- **Tanggal Plan:** `2026-12-13`
- **Urutan Plan:** `#003` — kelanjutan plan aktif, bukan plan baru.
- **Modul/Surface:** `slint-migration`
- **Mode & Tier:** `REFACTOR` | `FULL`
- **Rujukan:** [work doc #003](docs/2026-12-12-003-slint-prerequisites.md), [roadmap Slint](docs/slint-migration-plan.md), [inventaris kode](docs/code-inventory.md)
- **Plan Notch #002:** tetap terpisah dan tidak diubah.

## 2. Tujuan & Batas

1. Menutup Fase C: settings aman dipakai saat Tauri dan Slint berjalan berdampingan; EventSink memiliki dispatcher runtime dan menerima event dari producer yang sudah dimigrasikan; WindowController lulus pemeriksaan lifecycle host.
2. Menutup Fase D sebagai port Fase 1 roadmap: logika domain yang dapat dipakai ulang berada di `ethra-core`/`ethra-win32`, sedangkan `src-tauri` hanya menyisakan adapter kompatibilitas selama transisi.
3. Mempertahankan nama dan payload 40 `ShellEvent`, key/nilai settings `bloom-*`, lokasi `%APPDATA%/bloom`, serta perilaku Tauri yang aktif.
4. Mempertahankan pemulihan taskbar, crash marker, watchdog, single-instance, dan pembersihan AppBar pada setiap jalur shutdown/restart.

### Asumsi yang Perlu Disepakati

> [!IMPORTANT]
> 1. C tidak mensyaratkan implementasi seluruh 40 handler fitur UI. Fase C menyediakan jalur event umum yang teruji dan menghubungkan producer yang sudah dimigrasikan; parity UI tiap fitur tetap dikerjakan pada fase Settings/Overlay/Notch.
> 2. Tauri tetap berjalan side-by-side hingga cutover Fase 7. Karena itu, penulisan `settings.json` dari dua proses harus memakai satu mekanisme writer lintas proses atau strategi single-writer yang terdokumentasi dan ditegakkan.
> 3. Fase D memakai nama crate aktual `ethra-*`; dokumentasi #002 yang masih menyebut `bloom-core`/`bloom-win32` tidak menjadi target implementasi.
> 4. Tiap subfase mengunci file aktualnya lewat CodeGraph sebelum implementasi; tabel di bawah membatasi tanggung jawab dan ukuran, sedangkan file target baru disesuaikan bila pemetaan caller menunjukkan kebutuhan.

## 3. Status dan Temuan Awal

- C1 raw settings map, C2 katalog event 40 varian, C3a `SlintEventSink`, dan C3b `Win32WindowController` sudah memiliki checkpoint.
- Callback `ethra-app` saat ini hanya logger. Producer/handler produksi belum dihubungkan.
- `RAW_SETTINGS_LOCK` hanya mengunci proses yang sama; Tauri masih punya jalur IO settings sendiri. Tauri `app_config_dir()` juga berbeda dari path kanonis core (`%APPDATA%/bloom`), sehingga C4 mencakup penyatuan path dan migrasi aman dari file legacy.
- Operasi `Win32WindowController` dijalankan pada thread pemanggil; lifetime HWND dan DPI-awareness bergantung pada caller.
- D1–D5 sudah memindahkan/menyatukan `MediaSessionItem`, logger, `AudioSessionInfo`, `WifiStatus`, dan `IntRect`/`ScreenRect`.
- Masih ada `state`, `updater`, settings/utils, domain Win32, services, dan logika command yang terikat ke Tauri. Roadmap Fase 1 mensyaratkan test port dan nol referensi `tauri::` di `ethra-core` serta `ethra-win32`.

## 4. Urutan Fase C — Tutup Kontrak Runtime

Semua fase diurutkan. Lanjut ke fase berikutnya setelah exit criteria fase aktif lulus dan checkpoint tercatat.

| Fase | Lingkup dan batas file | Exit criteria |
|---|---|---|
| **C4 — Settings lintas proses** | `crates/ethra-core/src/settings.rs`, `src-tauri/src/utils.rs`, `src-tauri/src/commands.rs` | Tauri dan Slint memakai `%APPDATA%/bloom/settings.json`; migrasi sekali jalan dari direktori Tauri lama memakai marker, merge dengan konflik kanonis-menang, dan membiarkan sumber lama utuh; save/import/reset memakai lock lintas proses yang sama; update parsial menjaga key lain dan nilai; malformed JSON tidak tertimpa; uji writer lintas proses lulus di Windows. |
| **C5 — Dispatcher EventSink** | `crates/ethra-app/src/event_sink.rs`, `crates/ethra-app/src/main.rs`, maksimal satu file test | Ganti logger PoC dengan dispatcher yang bisa mendaftarkan/menangani callback; dispatch tetap di event loop Slint; uji event sampai ke callback dan pastikan error enqueue diteruskan. Semua 40 nama/payload tetap lolos kontrak yang ada. |
| **C6a — Producer Alt+Tab** | `crates/ethra-win32/src/alttab.rs`, bridge Alt+Tab di `crates/ethra-overlay/src/bridge/`, maksimal dua file tambahan | Producer memakai injeksi `EventSink`/adapter bertipe; nama dan payload Alt+Tab tetap sama; tidak ada emit ganda atau ketergantungan baru pada `AppHandle` di producer yang dipindahkan. |
| **C6b — Producer mouse/edge** | `crates/ethra-win32/src/mouse.rs`, adapter host/overlay terkait, maksimal dua file tambahan | Event edge, pointer, overlap yang sudah dimigrasikan dikirim lewat sink; payload cocok kontrak dan hook berhenti bersih saat shutdown. |
| **C7 — WindowController host lifecycle** | `crates/ethra-app/src/main.rs`, `crates/ethra-win32/src/window_controller.rs`, maksimal dua file test/bridge | Registrasi dilakukan setelah HWND siap; unregister pada exit normal dan kegagalan setup; geometri, visibility dan click-through diuji pada dua window; batas thread/DPI dinyatakan dan dipatuhi. |
| **C8 — QA dan penutupan C** | Tidak mengubah kode kecuali remediasi fase terpisah; docs #003 dan `MODULE.md` | QA independen lulus; semua producer yang telah dimigrasikan tercatat; C ditandai `DONE` hanya setelah C4–C7 lulus. Handler UI fitur yang belum dimigrasikan tetap menjadi item E/G. |

### Gate Fase C

- `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked`, `src-tauri cargo check --locked`, `git diff --check`.
- Smoke test Windows: dua window Slint, event loop dispatch, registrasi/unregistrasi HWND, operasi controller dan shutdown normal.
- Uji settings saat dua proses hidup: update serentak tidak kehilangan key; key asing dan bentuk string tetap terjaga.
- Audit CodeGraph callers untuk producer, sink, dispatcher dan operasi window; kontrak seluruh event yang sudah dikatalogkan tetap kompatibel.

## 5. Urutan Fase D — Port Domain Backend

Tiap entri D berikut adalah satu atau beberapa subfase kecil. Pecah `services.rs` dan `commands.rs` berdasarkan domain, maksimal empat file per subfase; jangan memindahkan file raksasa utuh sekaligus.

| Fase | Lingkup utama | Target modular | Exit criteria |
|---|---|---|---|
| **D6a — DTO bersama tersisa** | DTO di `src-tauri/src/types.rs` | `ethra-core/src/types.rs` dan re-export Tauri; maksimal empat file | Tidak ada definisi duplikat untuk DTO yang sudah menjadi kontrak lintas host; serialisasi kompatibel; caller Tauri tetap compile. |
| **D6b — State host-independent** | Pisahkan atomics/cache/state domain dari `AppHandle`, posisi/ukuran Tauri, dan handle host | `src-tauri/src/state.rs`, modul baru di `ethra-core`, maksimal dua adapter | Core bebas `tauri::`; state host-specific diinjeksi; lifecycle, lock dan ownership setiap static terdokumentasi dan diuji. |
| **D7 — Updater** | Pisahkan parsing manifest, version/state logic, signature/download orchestration dari command facade Tauri | `src-tauri/src/updater.rs`, modul `ethra-core` updater, maksimal dua file tambahan | Pure logic dan persisted state diuji; wrapper Tauri menjaga command/event lama; core bebas `tauri::`. |
| **D8a — Settings IO dan utilitas data** | Pindahkan utilitas settings/cache/pinned-app yang platform-agnostik | `src-tauri/src/utils.rs`, `crates/ethra-core/src/settings.rs`, maksimal dua file | API raw-map tetap menjaga key asing/nilai string; import/export/reset dan cache punya caller yang jelas; tidak ada lost update lintas proses. |
| **D8b — Monitor/DPI dan audit icon/thumbnail primitives** | Verifikasi monitor/work-area dan raw RGBA yang telah ada di `ethra-win32`; ekstrak konversi DPI murni | `crates/ethra-win32/src/window_controller.rs`, maksimal empat file | Konversi 0/96/144/192 DPI teruji; monitor/`RgbaImageData` callers tetap kompatibel. WIC Base64 Tauri ditunda ke D16 karena dipakai command legacy dan melampaui batas file untuk port terisolasi. |
| **D9a — DTO Notifications** | Konsolidasikan payload Tauri dengan DTO event core | `src-tauri/src/notifications.rs` (1 file) | Path lama `notifications::WindowsNotification` dan delapan field JSON dipertahankan; payload event core identik. **DONE:** `1d3d0fc`. |
| **D9b1 — Lifecycle listener Notifications** | Hentikan subscription WinRT sebelum cleanup native pada semua jalur shutdown | `src-tauri/src/notifications.rs`, `commands.rs`, `main.rs`, `updater.rs` (4 file) | Semua jalur Quit/Restart/exit berhenti sebelum restore taskbar/AppBar; stop bersamaan menunggu unregister selesai; no-restart setelah stop. **DONE:** `7c62bcc`. |
| **D9b2 — Layanan domain Notifications** | Pindahkan permission/list/clear/remove/open, parsing, dan listener ke `ethra-win32` | `crates/ethra-win32/src/notifications.rs`, `crates/ethra-win32/src/lib.rs`, root `Cargo.toml` (3 file) | Layanan WinRT menerima `Arc<dyn EventSink>`; payload added dan removed tetap cocok dengan event core; parser/fallback, record gagal, sort, status, dan validasi teruji. **DONE:** `60f1412`. |
| **D9b3 — Adapter Notifications Tauri** | Jadikan command Tauri wrapper layanan Win32 | `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/src/notifications.rs`, `src-tauri/src/main.rs` (4 file) | Signature command, string status/error, event raw, validasi App ID, dan prompt permission main-thread tetap kompatibel; service diinisialisasi sebelum window menerima command dan seluruh shutdown path memakai satu owner listener. **DONE:** `051bb79`. |
| **D10a — DTO Wi-Fi** | Konsolidasikan kontrak jaringan Tauri dengan core | `crates/ethra-core/src/wifi.rs`, `crates/ethra-core/src/lib.rs`, `src-tauri/src/wifi.rs` (3 file) | DTO `WifiNetwork`/`WifiNetworkList` memiliki satu definisi; path Tauri, fields, urutan list, dan JSON `Option` tetap kompatibel. **DONE:** `b881a3f`. |
| **D10b — Layanan WLAN dan watcher** | Pindahkan scan, profile, connect/disconnect/forget, SSID/IP/VPN, callback WLAN, dan fitur Win32 workspace yang diperlukan | `crates/ethra-win32/src/wifi.rs`, `crates/ethra-win32/src/lib.rs`, `Cargo.toml` (3 file) | Operasi dan error legacy tetap; event `wifi-changed` dikirim sebagai payload null melalui `EventSink`; ownership watcher eksplisit dan dapat dihentikan; fitur Win32 eksplisit dan pure contract/helper diuji. **DONE:** `83038fb`. |
| **D10c1 — Watcher dapat dimiliki host** | Pastikan owner WLAN opaque handle dapat dipindahkan ke singleton host secara tersinkronisasi | `crates/ethra-win32/src/wifi.rs` (1 file) | Watcher memenuhi `Send + Sync` tanpa mengekspos handle atau membuat akses bersamaan; alasan thread-safety didokumentasikan dan diuji sebagai trait bound. **DONE:** `d0ac6ac`. |
| **D10c2 — Adapter Wi-Fi Tauri** | Sambungkan command Tauri ke layanan Win32 dan hentikan watcher pada seluruh jalur shutdown | `src-tauri/src/wifi.rs`, `src-tauri/src/main.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/updater.rs` (4 file) | Enam signature command dan `spawn_blocking` tetap kompatibel; helper SSID/IP tetap tersedia bagi `get_wifi_status`; satu watcher diinisialisasi saat setup dan dihentikan sebelum restore taskbar/AppBar, dengan RunEvent Exit sebagai fallback. Dependency `ethra-win32` sudah tersedia. **DONE:** `ecb47cb`. |
| **D11a — Layanan radio bersama** | Pindahkan get/set WinRT Radio yang dipakai Wi-Fi dan Bluetooth ke Win32 | `Cargo.toml`, `crates/ethra-win32/src/lib.rs`, `crates/ethra-win32/src/radio.rs`, `src-tauri/src/commands.rs` (4 file) | Error, akses, dan fallback radio tetap kompatibel; command Wi-Fi/Bluetooth dan `spawn_blocking` tidak berubah. **DONE:** `a618302`; smoke perangkat fisik tetap diperlukan. |
| **D11b1 — Prasyarat dependency Bluetooth** | Aktifkan fitur Windows dan dependency WinRT/collections untuk crate Win32 | `Cargo.toml`, `crates/ethra-win32/Cargo.toml`, `Cargo.lock`, `src-tauri/Cargo.lock` (4 file) | Fitur Bluetooth, Enumeration, KernelStreaming, FunctionDiscovery dan Shell PropertiesSystem tersedia pada workspace; dependency `windows-collections` terkunci pada kedua lockfile; workspace dan Tauri gates lulus. **DONE:** `66dd4ac`; belum ada domain Bluetooth yang dipindahkan. |
| **D11b2 — Layanan Bluetooth native** | Pindahkan enumerasi, list, koneksi audio, discovery, pairing, dan watcher ke `ethra-win32` | `crates/ethra-win32/src/lib.rs`, `crates/ethra-win32/src/bluetooth.rs` (2 file) | Service tidak bergantung pada Tauri; output list, sort/merge, error, dan raw events kompatibel; watcher paired/discovery punya owner eksplisit dan stop idempoten; jawaban pairing tertunda dilepas saat stop. **DONE:** `e717c9b`; adapter Tauri dan shutdown tetap D11c–D11d. |
| **D11c — Adapter Bluetooth Tauri** | Sambungkan enam command ke service dan sink EventSink AppHandle | `src-tauri/src/bluetooth.rs`, `src-tauri/src/main.rs` (2 file) | Nama/signature command dan `spawn_blocking` tetap; `bluetooth-changed` null, nearby array terurut, pairing payload `{id,kind,pin}` tetap; service dimulai sekali saat setup. **DONE:** `fb6eb02`; stop host pada seluruh jalur exit/restart tetap D11d. |
| **D11d — Lifecycle Bluetooth watcher** | Hentikan watcher paired/discovery sebelum cleanup taskbar/AppBar pada semua exit/restart | `src-tauri/src/bluetooth.rs`, `src-tauri/src/main.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/updater.rs` (4 file) | Stop no-op sebelum init dan idempoten setelahnya; dipanggil pada console-control, tray, command Quit/Restart, updater, dan Exit fallback; kegagalan dicatat tanpa melewati cleanup lain; Exit fallback melepas AppBar sebelum restore taskbar. **DONE:** `5cd71c3`; smoke Bluetooth fisik masih diperlukan. |
| **D12a — DTO ShelfPreview** | Pindahkan DTO JSON preview ke core; pertahankan path Tauri | `crates/ethra-core/src/shelf.rs`, `crates/ethra-core/src/lib.rs`, `src-tauri/src/shelf_preview.rs` (3 file) | Bentuk JSON `thumb`/`text`/`folder` dan null tetap sama; test serialisasi lulus. **DONE:** `c85ed8f`. |
| **D12b — Dependency preview** | Siapkan dependency gambar/ZIP/base64 dan fitur WinRT PDF untuk crate Win32 | `Cargo.toml`, `crates/ethra-win32/Cargo.toml`, `Cargo.lock` (3 file) | Dependency/fitur tersedia di workspace tanpa menghapus dependency Tauri yang masih dipakai. **DONE:** `075095e`. |
| **D12b2 — Lock Tauri** | Sinkronkan lock terpisah host Tauri dengan dependency baru `ethra-win32` | `src-tauri/Cargo.lock` (1 file) | `src-tauri cargo check/test --locked` berjalan tanpa drift lock; dependency crate target ter-resolve. **DONE:** `f2116ef`. |
| **D12c — Service preview** | Pindahkan generator folder, image, PDF, Office/OpenDocument, teks dan guard ukuran ke Win32; adapter tetap menghasilkan data URI Tauri | `crates/ethra-win32/src/shelf_preview.rs`, `crates/ethra-win32/src/lib.rs`, `src-tauri/src/shelf_preview.rs`, `crates/ethra-win32/src/icon.rs` (4 file) | Signature command dan JSON tetap kompatibel; pure parsing/guard tests lulus; implementasi Win32 bebas Tauri. **DONE:** `109739b`; Explorer/PDF runtime smoke belum dilakukan. |
| **D12d — Native drag-in** | Pindahkan OLE `IDropTarget`, ekstraksi CF_HDROP/CF_UNICODETEXT dan konversi event ke Win32 | `Cargo.toml` (fitur Win32 COM), `crates/ethra-win32/src/shelf.rs`, `crates/ethra-win32/src/lib.rs` (3 file) | EventSink menerima payload typed dengan JSON yang sama; owner eksplisit menjaga STA dan revoke HWND. **DONE:** `cbb1c4d`; live HWND smoke masih pending. |
| **D12d2 — Revoke HWND Shelf usang** | Anggap HWND yang sudah dihancurkan sebagai ter-revoke oleh OS agar registrasi WebView2 baru tidak terhalang | `crates/ethra-win32/src/shelf.rs` (1 file) | Stop melepas target milik HWND yang tidak lagi valid dan tetap menjaga OLE owner bila HWND hidup gagal dicabut; tes/check terarah lulus. **DONE:** `c3f0a77`; race `IsWindow`/`Revoke` tetap non-atomic dan live HWND smoke masih pending. |
| **D12e — Adapter dan lifecycle drag-in** | Hubungkan service dengan AppHandle; pertahankan registrasi ulang WebView2 dan revoke sebelum teardown | `src-tauri/src/shelf.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/main.rs`, `src-tauri/src/updater.rs` (4 file) | Setup berulang aman; semua jalur Quit/Restart/console/updater/Exit mencabut target lewat main STA sebelum window cleanup; error revoke dicatat tanpa menghentikan cleanup. **DONE:** `4436207`; live OLE/WebView2 smoke pending; timeout 3 detik tidak membatalkan callback, Exit fallback mencoba stop lagi. |
| **D12f — Audit drag-out** | Audit caller React/plugin dan kontrak native drag-out; tunda `DoDragDrop` sampai Shelf UI Slint terintegrasi dan lulus smoke Windows | Audit docs; implementasi berikutnya dibatasi ke file yang terpetakan | `startDrag` hanya mendukung file; path tunggal/seleksi, thumbnail/fallback, completion, self-drop dan listener diverifikasi. **DONE (audit):** dependency `tauri-plugin-drag` dipertahankan; native `DoDragDrop` ditunda sampai integrasi UI Slint dan smoke Windows. |
| **D12 — Gate Shelf (software)** | QA independen, kontrak event/preview, lifecycle OLE dan sinkronisasi docs | Workspace, Tauri dan docs | **DONE (software):** D12a–D12f software gates/QA PASS; live OLE/WebView2 smoke dicatat terpisah dan masih pending. |
| **D13a — DTO dan helper DockExtra** | Pindahkan DTO serta helper pure DockExtra ke core dengan re-export kompatibilitas Tauri | `crates/ethra-core/src/dock_extras.rs`, `crates/ethra-core/src/lib.rs`, `src-tauri/src/dock_extras.rs` (3 file) | DTO/serialisasi dan helper pure teruji; path Tauri lama tetap tersedia; tidak memindahkan operasi Win32 folder/drive/eject. **DONE:** `0be7446`; konstanta tipe drive tetap menjadi coupling semantik kecil yang diterima. |
| **D13b — Listing dan ikon DockExtra** | Pindahkan listing folder/drive dan ekstraksi ikon ke service `ethra-win32`, mengikuti caller command Tauri yang ada | `Cargo.toml` (WNet feature), `crates/ethra-win32/src/dock_extras.rs`, `crates/ethra-win32/src/lib.rs`, `src-tauri/src/dock_extras.rs` (4 file) | Output dan urutan `get_dock_extras` kompatibel; drive constants/helper pure dari core dipakai tanpa duplikasi; open/eject tetap di adapter Tauri. **DONE:** `75c074b`; runtime smoke dilanjutkan sebagai D13c. |
| **D13c — Open/eject DockExtra** | Pindahkan operasi open/eject drive/folder ke service `ethra-win32`, biarkan command Tauri sebagai dispatcher tipis | `crates/ethra-win32/src/dock_extras.rs`, `src-tauri/src/dock_extras.rs` (2 file) | Error Windows, aksi open/eject dan dispatch Tauri tetap kompatibel. **DONE:** `2bab50f`; runtime Windows smoke drive/network/icons/recycle-bin/open/eject masih pending. |
| **D13 — Gate Dock Extras (software)** | QA independen dan sinkronisasi kontrak/service/docs | Workspace, Tauri, docs | **DONE (software):** D13a–D13c software gates lulus; runtime Windows smoke untuk drive/network/icons/recycle-bin/open/eject tetap pending terpisah. |
| **D14a — DTO TrayApp** | Konsolidasikan kontrak tray ke core dan jaga path Tauri dengan re-export | `crates/ethra-core/src/tray.rs`, `crates/ethra-core/src/lib.rs`, `src-tauri/src/tray.rs` (3 file) | Field/JSON `name`, `path`, `tray_ids`, `window_handles` tetap identik; serialize test mencakup empty dan populated values; tidak pindahkan enumerasi. **DONE:** `15bc000`; QA PASS, workspace 110 tes/check/Clippy, Tauri check dan 39 lulus/1 ignored. Rustfmt terarah pada core/lib; drift fmt lama di `src-tauri/src/tray.rs` tidak disentuh. |
| **D14b — Discovery/enumeration tray** | Pindahkan discovery, grouping, ordering dan validasi icon ke Win32 | `Cargo.toml` (`Win32_UI_Accessibility`, `Win32_System_Registry`), `crates/ethra-win32/src/tray.rs`, `crates/ethra-win32/src/lib.rs`, `src-tauri/src/tray.rs` (4 file) | Win32 bebas Tauri; app-name resolver diinjeksi adapter; grouping/order dan tray ID legacy kompatibel. **DONE:** `5ece1cd`; QA PASS, workspace 111 tes/check/Clippy, Tauri check dan 38 lulus/1 ignored, diff-check. Rustfmt modul Win32 baru; drift fmt lama di blok UIA Tauri tidak disentuh. Medium-integrity runtime smoke pending. |
| **D14c1 — Host interface, exposure dan activation** | Pindahkan guard exposure Explorer, activation UIA dan fallback mouse ke Win32; Tauri menyediakan adapter host dan mempertahankan signature `interact` | `crates/ethra-win32/src/tray.rs`, `src-tauri/src/tray.rs` (2 file) | Atomic tray-interaction guard mencegah konflik/shutdown; state taskbar dan posisi dikonsultasikan lewat host interface; Invoke → LegacyIAccessible → mouse fallback kompatibel; exposure pulih pada semua hasil. **DONE:** `ba47235`; QA PASS; workspace 111 tes/check/Clippy, Tauri 38 lulus/1 ignored dan check/clippy; 11 warning Clippy lama pada file lain; diff-check lulus. Smoke medium-integrity masih pending. |
| **D14c2 — Context menu dan cleanup** | Pindahkan penempatan menu native, menu-close wait dan fallback fokus dari Tauri ke Win32; hapus duplikasi Tauri | `crates/ethra-win32/src/tray.rs`, `src-tauri/src/tray.rs` (2 file; commands.rs tetap memakai wrapper yang sama) | Menu tetap terikat ke icon/path, timeout/fallback fokus sama; cleanup popup, cursor, taskbar dan host guard berjalan pada sukses/error; command IPC tidak berubah. |
| **D14 — Gate software dan smoke tray** | QA independen, parity kontrak dan smoke Windows pada integritas medium | Workspace, Tauri, dan smoke manual | Check/Clippy/test lulus; smoke Explorer tray, grouping/order, promoted/overflow, activation, context menu dan cleanup lulus pada medium-integrity; tidak ada state exposure tertinggal. |
| **D15a — Keyboard dan Alt+Tab hooks** | Potongan keyboard hook dari `services.rs` | `services.rs`, modul `ethra-win32/alttab.rs`, maksimal dua file tambahan | Hook lifecycle tidak bocor; shortcut/selection parity teruji; event keluar melalui injected sink. |
| **D15b — AppBar/taskbar lifecycle** | AppBar, hide/restore, watchdog, crash marker, single-instance | `services.rs`, `utils.rs`, `state.rs`, modul Win32 khusus, maksimal empat file | Semua jalur exit/restart/crash memulihkan taskbar dan melepas AppBar; watchdog dan marker teruji; tidak mengubah invariant Bloom. |
| **D15c — Audio, SMTC dan visualizer** | WASAPI sessions, media session, FFT, native OSD | `services.rs`, `crates/ethra-win32/src/audio.rs`, DTO/bridge terkait, maksimal empat file | Kontrol dan payload media/audio tetap kompatibel; worker berhenti aman; visualizer dibatasi saat UI tidak aktif. |
| **D15d — Display, monitor dan capture** | Brightness/accent watcher, monitor/window events, DWM thumbnails | `services.rs`, modul Win32 display/thumbnail, maksimal empat file | DPI/multi-monitor dan raw RGBA benar; watchers dilepas; caller lama tetap terlayani. |
| **D16a–D16d — Command domain slices** | Pecah `commands.rs` per window/lifecycle, apps/dock, media/audio/display, settings/system | `src-tauri/src/commands.rs` plus maksimal tiga modul target per subfase | Command Tauri menjadi adapter tipis; logika berada di core/Win32/bridge; `generate_handler!` dan bentuk return tetap kompatibel selama side-by-side. |
| **D17 — Gate port backend** | Caller audit, taskbar/AppBar audit, penyelarasan docs | Workspace target dan docs terkait | Test lama sudah berada di crate target; `cargo check/clippy/test --workspace --locked` lulus; tidak ada referensi `tauri::` di `ethra-core`/`ethra-win32`; status D dapat ditutup. |

### Urutan eksekusi D14 — 2026-12-14, Plan #003

1. **D14a — DTO TrayApp:** tambahkan model serializable dan JSON compatibility tests di core; export dari `ethra-core::lib`; pertahankan `src-tauri::tray::TrayApp` lewat re-export.
2. **D14b — Discovery/enumeration:** pindahkan registry/UIA discovery dan enumeration ke `ethra-win32::tray`; aktifkan `Win32_UI_Accessibility` dan `Win32_System_Registry`; injeksikan resolver nama aplikasi dari adapter Tauri dan pertahankan grouping/order/promoted/overflow.
3. **D14c1 — Host/exposure/activation:** pindahkan guard exposure dan activation UIA ke Win32 dengan `TrayHost` tipis dari Tauri; pertahankan `interact(key, context_menu)` wrapper dan semua jalur restore.
4. **D14c2 — Context menu/cleanup:** pindahkan penempatan/hold/wait dan fallback fokus menu native ke Win32; hapus implementasi duplikat Tauri tanpa mengubah command IPC.
5. **Manual smoke setelah D14c2:** jalankan pada medium-integrity; cek ikon Explorer tray, grouping/order, promoted dan overflow, activation, menu open/close, serta cleanup setelah sukses dan error. Pastikan taskbar/Explorer kembali ke keadaan awal dan aturan exposure Bloom tetap utuh.

### Aturan Pemecahan D15 dan D16

- D15a–D15d dan D16a–D16d hanya judul kelompok; implementasi tetap dilakukan satu subfase kecil pada satu waktu dan checkpoint terpisah.
- Sebelum tiap subfase, explorer memetakan simbol/callers dan menyusun daftar file aktual 1–4. Bila tidak muat, pecah lagi sebelum delegasi.
- Perubahan lintas crate dilakukan berurutan: kontrak/tipenya dulu, implementasi domain berikutnya, adapter Tauri/host setelahnya.
- D9 dipecah: D9a menyatukan DTO dan menjaga payload legacy; D9b1 menutup lifecycle listener pada semua jalur exit; D9b2 memindahkan domain WinRT; D9b3 menyambungkan adapter Tauri. Tiap subfase memiliki checkpoint dan gate sendiri.

### Gate Fase D

- Untuk setiap subfase Rust: `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked`, `src-tauri cargo check --locked` selama adapter Tauri masih dipakai, dan `git diff --check`.
- QA independen mengaudit CodeGraph callers, kompatibilitas event/settings, watcher cleanup, serta seluruh jalur taskbar/AppBar.
- Fase D hanya `DONE` setelah modul domain yang dijadwalkan di atas selesai dan gate Fase 1 roadmap (termasuk nol `tauri::` di `ethra-core`/`ethra-win32`) lulus.

## 6. Checkpoint dan Dokumentasi

1. Sebelum tiap subfase, periksa `git status --short` dan daftar file yang boleh berubah; jangan stage file #002 atau file unrelated.
2. Setelah implementasi dan QA subfase `PASS`, Orchestrator memperbarui tabel/log Fase C atau D di work doc #003, lalu membuat commit konvensional terisolasi.
3. `MODULE.md`, `docs/code-inventory.md`, dan roadmap diperbarui saat cakupan crate, file, event, atau domain berubah signifikan. `SETTINGS.md` berubah hanya bila key/kontrak settings berubah.
4. Fase C dan D memiliki checkpoint sendiri; jangan finalisasi #003 atau mulai E–H sampai kedua gate lulus dan status file konsisten.

## 7. Urutan Kerja

1. Fase C4–C8, satu subfase per tahap.
2. Fase D6a–D17, tiap domain dipisah maksimal empat file dan diverifikasi sebelum lanjut.
3. QA akhir independen atas C dan D, kemudian sinkronkan work doc #003, module, inventory dan roadmap.
4. Setelah approval hasil plan dan tiap exit criteria fase terpenuhi, Fase E–H berjalan sesuai plan #003.
