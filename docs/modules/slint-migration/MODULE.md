# Modul Slint Migration

## Tujuan

Migrasikan Bloom dari Tauri + React ke host Slint secara bertahap, sambil menjaga aplikasi aktif dan kompatibilitas data pengguna sampai cutover penuh.

## Batas Arsitektur

- `ethra-core`: DTO, event typed, settings store, dan logika platform-agnostik.
- `ethra-win32`: operasi Windows dan adapter `WindowController` berbasis HWND.
- `ethra-overlay`: sidecar Overlay Slint selama transisi.
- `ethra-app`: PoC host Slint; belum menjadi host produksi pengganti Tauri.
- `src-tauri`: tetap menjadi aplikasi aktif; wrapper kompatibilitas dipertahankan selama port domain.

## Invarian

- Key settings dan folder pengguna tetap memakai prefix/path `bloom-*` dan `%APPDATA%/bloom`.
- Payload event memakai nama dan bentuk raw yang kompatibel dengan listener lama.
- Pemanggil `WindowController` harus menyelaraskan lifetime HWND; validasi dan pemakaian native handle tidak atomik.
- Semua jalur lifecycle produksi harus mempertahankan pemulihan taskbar dan pembersihan AppBar.

## Change Log

- 2026-12-13: C2b memetakan 40 `ShellEvent`; C3 menambahkan adapter EventSink dan WindowController untuk PoC; D1 memindahkan `MediaSessionItem` ke core; D2 memindahkan logger diagnostik dengan wrapper Tauri kompatibel. Detail verifikasi ada di [work doc #003](../../2026-12-12-003-slint-prerequisites.md).
- 2026-12-13: D3 menyatukan `AudioSessionInfo` ke `ethra-core::audio`, menambahkan serialisasi, dan menjaga export Tauri lama.
- 2026-12-13: D4 memindahkan `WifiStatus` ke `ethra-core::types`; `Option` tetap diserialisasi sebagai JSON null dan caller Tauri memakai re-export.
- 2026-12-13: D5 menyatukan `IntRect` dengan `ethra-core::types::ScreenRect`; re-export menjaga import dan bentuk JSON Tauri, dengan tes serialisasi serta round-trip.
- 2026-12-13: C4 menyatukan path settings Tauri/Slint di `%APPDATA%/bloom/settings.json`, menambahkan OS file lock lintas proses, dan migrasi sekali jalan dari path Tauri lama tanpa menghapus file sumber.
- 2026-12-13: C5 mengganti logger PoC `SlintEventSink` dengan router handler terdaftar; tes backend headless memverifikasi callback berjalan di thread event loop dan enqueue error diteruskan.
- 2026-12-13: C6a mengarahkan producer keyboard/edge Alt+Tab ke `EventSink`; konversi typed menjaga lima nama/payload dan Overlay mempertahankan satu dispatcher UI.
- 2026-12-13: C6b mengarahkan mouse edge ke sink yang sama dan mengelola kedua hook melalui handle thread ber-owner; Overlay mengirim `WM_QUIT`, melepas hook pada worker, lalu join setelah event loop.
- 2026-12-13: C7 menambahkan guard registrasi HWND host yang rollback dan unregister terbalik pada semua hasil event loop; tes dua HWND memverifikasi geometri, visibility, dan click-through secara terpisah.
- 2026-12-13: C7 menunda registrasi HWND sampai event loop Winit aktif setelah smoke menemukan handle belum siap langsung setelah `show()`; retry terbatas dan cleanup dua HWND diverifikasi pada smoke. C8 menutup Fase C setelah gate workspace/Tauri PASS.
- 2026-12-13: D6a memindahkan `AppInfo` dan `VirtualDesktopInfo` ke `ethra-core::types` dengan re-export Tauri dan tes Serde kompatibilitas.
- 2026-12-13: D6b memindahkan nilai display-control ke `DisplayControlState` host-independent; singleton `Arc` tetap dimiliki Tauri dan dibagi command/worker.
- 2026-12-13: D7 memindahkan updater result/state DTO, parser tanggal dan policy versi/umur/retry ke core; re-export result dan integrasi plugin Tauri tetap kompatibel.
- 2026-12-13: D8a menambahkan IO dokumen settings JSON generik di core, terpisah dari RawSettings string-map; wrapper Tauri tetap menjaga lock transaksi, cache, path, dan migrasi.
- 2026-12-13: D8b mengunci konversi DPI 96-baseline sebagai helper murni di WindowController; audit memastikan monitor/work-area dan raw RGBA icon sudah di `ethra-win32`, sedangkan WIC Base64 tetap menjadi adapter Tauri hingga D16.
- 2026-12-13: D9a menyatukan DTO notifikasi Tauri dengan `WindowsNotificationPayload` core melalui re-export kompatibel; tes menjaga delapan field JSON dan payload event raw. Listener WinRT dan shutdown lifecycle dijadwalkan sebagai subfase D9b.
- 2026-12-13: D9b1 menambahkan unregister listener sebelum semua jalur cleanup taskbar/AppBar; stop serentak menunggu penyelesaian token removal, start ditolak setelah shutdown, dan RunEvent Exit tetap fallback. Pemindahan domain WinRT dan adapter Tauri dijadwalkan sebagai D9b2–D9b3.
- 2026-12-13: D9b2 menambahkan `WindowsNotificationService` di `ethra-win32` dengan typed EventSink, request permission UI-thread, list toast, operasi clear/remove/open, parsing kompatibel dan lifecycle listener. Tauri adapter lama tetap aktif sampai D9b3.
- 2026-12-13: D9b3 mengganti duplikasi WinRT Tauri dengan wrapper command ke singleton `WindowsNotificationService`; event raw tetap melewati EventSink/AppHandle dan semua jalur shutdown memakai owner listener yang sama.
- 2026-12-13: D10a memindahkan DTO `WifiNetwork` dan `WifiNetworkList` ke `ethra-core::wifi`; re-export menjaga path Tauri dan test menjaga shape JSON/null. Operasi WLAN dan lifecycle watcher dijadwalkan di D10b–D10c.
- 2026-12-13: D10b memindahkan scan/connect/profile dan IP/VPN lookup ke `ethra-win32`; watcher EventSink memakai owner eksplisit, unregister, dan drain callback. QA race stop/connect diselesaikan dengan gate bersama; adapter Tauri dan smoke perangkat masih tersisa di D10c.
- 2026-12-13: D10c1 membuat `WifiNotificationWatcher` dapat dimiliki `Arc` di host tanpa `unsafe impl Send/Sync`; token WLAN opaque hanya dikonversi untuk FFI dan compile-time trait test lulus. Adapter Tauri dan lifecycle semua shutdown path tetap dikerjakan di D10c2.
- 2026-12-13: D10c2 mengganti implementasi WLAN Tauri dengan adapter EventSink ke watcher tunggal; signature command dan `get_wifi_status` wrappers tetap. Stop mencakup console-control, tray, command Quit/Restart, updater, dan Exit fallback; smoke perangkat Wi-Fi tetap diperlukan.
- 2026-12-13: D11a memindahkan helper WinRT get/set radio Wi-Fi/Bluetooth ke `ethra-win32::radio`; keempat caller radio Tauri tetap memakai command dan `spawn_blocking` yang sama. Workspace dan Tauri QA PASS; verifikasi toggle radio perangkat Windows fisik masih diperlukan. Checkpoint `a618302`.
- 2026-12-13: D11b1 menambahkan fitur Windows Bluetooth/Enumeration/FunctionDiscovery/KernelStreaming/Shell PropertiesSystem serta `windows-collections 0.3.2` ke crate Win32 dan kedua lockfile. Ini hanya prasyarat kompilasi; service device, discovery/pairing dan watcher tetap pending di D11b2–D11d. Checkpoint `66dd4ac`.
- 2026-12-13: D11b2 menambahkan `ethra_win32::bluetooth::BluetoothService` bebas Tauri untuk operasi device/audio, discovery, pairing dan watcher dengan EventSink; stop menolak operasi baru, menyelesaikan pending pairing, serta menguras operasi/callback aktif. Adapter command Tauri masih dijadwalkan di D11c dan shutdown host di D11d; smoke perangkat nyata belum dilakukan. Checkpoint `e717c9b`.
- 2026-12-13: D11c menyambungkan keenam command Bluetooth ke singleton `BluetoothService`; AppHandle hanya berada pada adapter EventSink, command/`spawn_blocking` dan re-export `BtDevice` tetap kompatibel, watcher mulai saat setup dan kegagalannya hanya dicatat. Shutdown host tetap perlu memanggil stop service di D11d; smoke Bluetooth fisik belum dilakukan. Checkpoint `fb6eb02`.
- 2026-12-13: D11d menghubungkan stop service Bluetooth sebelum cleanup pada console-control, tray, command Quit/Restart, updater before-exit dan RunEvent Exit fallback. Stop no-op sebelum init/idempoten dan error tidak mencegah pemulihan taskbar; fallback Exit juga melepas AppBar terlebih dahulu. Urutan Wi-Fi→Notifications dipertahankan; smoke perangkat fisik masih diperlukan. Checkpoint `5cd71c3`.
- 2026-12-13: D12a memindahkan DTO `ShelfPreview` ke `ethra-core::shelf`; `src-tauri::shelf_preview::ShelfPreview` tetap tersedia lewat re-export dan JSON `thumb`/`text`/`folder`, termasuk null, tidak berubah. QA PASS; workspace 88 tes dan Tauri 45 lulus/1 ignored. Checkpoint `c85ed8f`.
- 2026-12-13: D12b menyiapkan base64/image/zip serta fitur Windows PDF/Storage untuk `ethra-win32`; codec image hanya mencakup format yang dipakai preview Shelf. Dependency dan lock Tauri lama tetap aktif. QA PASS; workspace 88 tes/check/Clippy dan diff-check lulus; rustfmt penuh menampilkan drift lama di luar scope. Checkpoint `075095e`.
- 2026-12-13: D12b2 menyelaraskan `src-tauri/Cargo.lock` dengan dependency base64/image/zip yang dipakai `ethra-win32`; Tauri `cargo check --locked` dan test (43 lulus/1 ignored) serta diff-check lulus. QA PASS. Checkpoint `f2116ef`.
- 2026-12-13: D12c memindahkan generator preview Shelf ke `ethra-win32::shelf_preview`; adapter Tauri menjaga DTO dan data URI PNG, dengan HBITMAP→RGBA melalui helper icon bersama. QA PASS; workspace 95 tes/check/Clippy, Tauri 43 lulus/1 ignored/check, rustfmt terarah dan diff-check lulus. Explorer/PDF runtime smoke belum dilakukan. Checkpoint `109739b`.
- 2026-12-13: D12d memindahkan OLE Shelf drop-target ke `ethra-win32::shelf`; file/text drops diteruskan melalui `EventSink`. Adapter Tauri dan lifecycle HWND masih dijadwalkan di D12e. QA PASS; workspace 98 tes/check/Clippy, Tauri 43 lulus/1 ignored/check/test, rustfmt terarah dan diff-check lulus. Live HWND smoke pending. Checkpoint `cbb1c4d`.
- 2026-12-13: D12d2 menganggap HWND yang sudah tidak valid sebagai target yang otomatis dicabut OS; kegagalan revoke pada HWND hidup mempertahankan owner agar dapat dicoba ulang. `IsWindow` dan `Revoke` memiliki race non-atomic; live HWND smoke pending. QA PASS; workspace 99 tes/check/Clippy serta rustfmt dan diff-check terarah lulus. Checkpoint `c3f0a77`.
- 2026-12-13: D12e menghubungkan Shelf Win32 service ke adapter EventSink Tauri dengan owner TLS main-STA; setup melakukan registrasi awal/tertunda dan jalur teardown meminta stop terarah. Dispatch dibatasi 3 detik, tetapi timeout tidak membatalkan callback; Exit fallback mencoba ulang. QA PASS; workspace 99 tes/check/Clippy, Tauri check dan 43 lulus/1 ignored, dengan 13 warning Clippy lama. Live OLE/WebView2 smoke pending. Checkpoint `4436207`.
- 2026-12-13: D12f mengaudit drag-out Shelf: `App.tsx startDrag` mengirim file, dengan pointer capture kiri, threshold 6 px, selected paths/single path, thumbnail/fallback icon dan completion/self-drop rules. Listener menekan self-enter dan mendeduplikasi paths. Native `DoDragDrop` ditunda hingga UI Shelf Slint dan smoke Windows; `tauri-plugin-drag` dipertahankan aktif di App, main, Cargo manifest dan package lock. QA PASS; D12 runtime smoke masih pending. Checkpoint `audit`.
- 2026-12-13: Gate software D12 ditutup setelah D12a–D12f melewati QA/software gates; live OLE/WebView2 smoke tetap dicatat terpisah dan pending. D13a direncanakan untuk memindahkan DTO/helper pure DockExtra ke core dalam tiga file dengan Tauri compatibility re-export. Catatan docs checkpoint `#53`.
- 2026-12-13: D13a memindahkan `DockExtra`, `CustomFolder` dan helper parsing/label drive pure ke `ethra-core`, menjaga path Tauri lama melalui re-export. Konstanta tipe drive menyisakan coupling semantik kecil yang diterima; operasi open/eject tetap Tauri sampai port layanan berikutnya. QA PASS; workspace 103 tes/check/Clippy, Tauri 39 lulus/1 ignored/check, precedence test, rustfmt dan diff-check; 13 warning Clippy Tauri lama. Checkpoint `0be7446`.
- 2026-12-13: D13b memindahkan listing drive/folder, custom folders, recycle-bin entry dan ekstraksi/cache ikon Shell ke `ethra-win32::dock_extras`; `get_dock_extras` tetap adapter dan open/eject tetap Tauri. Fitur WNet diaktifkan untuk mapped drives. QA PASS; workspace 106 tes/check/Clippy, Tauri check dan 39 lulus/1 ignored, rustfmt terarah dan diff-check lulus. Runtime Windows smoke drive/network/icons/recycle-bin masih pending. Checkpoint `75c074b`.
- 2026-12-14: D13c memindahkan operasi open/eject ke `ethra-win32::dock_extras`; command Tauri menjadi dispatcher tipis. QA PASS; workspace 108 tes/check/Clippy, Tauri check dan 39 lulus/1 ignored, rustfmt serta diff-check lulus. Gate software D13 ditutup; runtime Windows smoke drive/network/icons/recycle-bin/open/eject masih pending manual. Checkpoint `2bab50f`.
- 2026-12-14: Plan note #003 menyiapkan D14a–D14c: TrayApp DTO/re-export, UIA/Registry discovery dengan injected app-name resolver, lalu activation/context-menu host interface dan Tauri lifecycle adapter. Manual medium-integrity smoke meliputi Explorer tray, grouping/order, promoted/overflow, activation/menu, dan cleanup.
- 2026-12-14: D14a memindahkan DTO `TrayApp` ke `ethra-core::tray`, menambahkan JSON serialization tests, dan mempertahankan compatibility re-export pada path Tauri. Field `name`, `path`, `tray_ids`, `window_handles` tidak berubah. QA PASS; workspace check/Clippy dan 110 tes, Tauri check dan 39 lulus/1 ignored. Rustfmt terarah core/lib; drift lama pada `src-tauri/src/tray.rs` tidak disentuh. Checkpoint `15bc000`; D14b/c tetap pending.
