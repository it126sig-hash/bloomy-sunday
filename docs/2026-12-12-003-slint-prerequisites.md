# #003 (2026-12-12) — Log Progres & Debugging: Prasyarat Slint Sebelum Notch

- **Urutan Plan:** `#003`
- **Tanggal Mulai:** 2026-12-12
- **Base Commit:** `9611f44`
- **Modul / Surface Terkait:** `slint-migration`
- **Mode Tugas:** `REFACTOR`
- **Status Keseluruhan:** `COMPLETED` — user mengonfirmasi smoke Overlay, lifecycle/taskbar-AppBar, tray, Dock Extras, audio, brightness, thumbnail, Wi-Fi/Bluetooth, dan Shelf/OLE/WebView2/live HWND PASS pada 2026-12-17. Detail exact DWM present-rate tetap belum diukur dan dicatat sebagai polish terpisah (#004).

## 1. Tujuan & Keputusan yang Disetujui User

1. Menyelesaikan prasyarat Slint Fase 0–3 sebelum melanjutkan migrasi Notch #002.
2. Mempertahankan crate target `ethra-*`; menggunakan prefix `bloom-*` untuk key settings lama.
3. Menjaga aplikasi Tauri tetap berfungsi selama migrasi side-by-side; cutover penuh tetap pada Fase 7.
4. Menambahkan host Slint utama `ethra-app`; Overlay sidecar saat ini dipertahankan selama transisi.

## 2. Pelacak Progres per Fase

| Fase | Lingkup | Agen | Status | Checkpoint Commit | Catatan |
|---|---|---|---|---|---|
| **A1** | Selaraskan inventaris dan roadmap dengan crate/host aktual | Orchestrator | `DONE` | `1c543f7` | Dokumen memperbarui target crate dari `bloom-*` menjadi `ethra-*` dan mencatat state migrasi aktual. |
| **A2** | Scaffold `ethra-app` dan integrasi workspace | `bloom-rust` | `DONE` | `a8c5955` | Host Slint mandiri berjalan sebagai anggota workspace; Tauri dan sidecar tetap tidak berubah. |
| **B1** | PoC dua window, transparency, click-through, renderer | `bloom-rust` | `DONE` | `a8b6bff` | Dua window terpisah; overlay transparan; mode interactive/click-through diverifikasi di desktop Windows. |
| **B2a1** | Mica pada host Slint | `bloom-rust` | `DONE` | `fa817ac` | DWM Mica tampil pada host frameless; workspace dan Clippy lulus. |
| **B2a2** | Native move area untuk window frameless | `bloom-rust` | `DONE` | `fa817ac` | `WindowMoveArea` tidak memindahkan window pada PoC; fallback caption drag Win32 berhasil dan tombol tetap interaktif. |
| **B2b** | Tray icon + menu Muda dengan Slint event loop | `bloom-rust` | `DONE` | `01b9224` | QA statis lulus. Low Integrity diblokir UIPI; run medium-integrity berhasil mendaftarkan tray. User mengonfirmasi ikon tampil dan menu `Show Controls` serta `Quit PoC` berfungsi. |
| **B3** | SharedPixelBuffer RGBA, font dan hasil renderer/backdrop | `bloom-rust` | `DONE` | `9c27f22` | Software renderer menampilkan sample RGBA per-pixel alpha dan font Syne; build/test lulus dan inspeksi visual PoC lulus. |
| **C** | EventBus, WindowController, settings compatibility | `bloom-rust` | `DONE` | `C8` | C4–C7 lulus QA akhir: path/lock settings, 40 kontrak event, routing producer Alt+Tab/mouse, cleanup hook dan registrasi HWND. Tes native dua HWND dan smoke host Winit membuktikan registrasi serta cleanup normal. |
| **C1** | Settings store raw-map kompatibel | `bloom-rust` + `bloom-qa` | `DONE` | `24474d9` | Key `bloom-*` tak dikenal dipertahankan; nilai string; malformed JSON ditolak. C4 melengkapi mutex proses dengan OS file lock lintas proses. |
| **C2a** | ShellEvent inti, EventSink dan kontrak WindowController | `bloom-rust` + `bloom-qa` | `DONE` | `532db39` | 10 event inti dan DTO payload bertipe cocok dengan kontrak Tauri; tidak ada emitter yang dipindah. |
| **C2b** | Lengkapi katalog event dan payload domain | `bloom-rust` + `bloom-qa` | `DONE` | `-` | C2b1 + C2b2a + C2b2b + C2b2c memetakan 40 event dengan payload kompatibel. Adapter runtime dibahas di C3. |
| **C2b1** | Event interaksi dan hover sederhana | `bloom-rust` + `bloom-qa` | `DONE` | `586aa2a` | 13 event ditambahkan; `payload()` mengeluarkan bentuk JSON mentah kompatibel, tanpa envelope enum. |
| **C2b2a** | Event Alt+Tab dan Shelf | `bloom-rust` + `bloom-qa` | `DONE` | `678d0c9` | Alt+Tab dan Shelf raw payload cocok dengan listener/emitter lama; belum ada runtime bridge. |
| **C2b2b** | Event Bluetooth, notifications dan updater | `bloom-rust` + `bloom-qa` | `DONE` | `57facf2` | Enam event kompleks memakai DTO typed; payload diverifikasi terhadap emitter Tauri dan listener TypeScript. Runtime bridge belum ada. |
| **C2b2c** | Event splash, dock shortcut dan refresh cuaca | `bloom-rust` + `bloom-qa` | `DONE` | `6465d1c` | `splash-done` null, `dock-win-number` angka mentah, `weather-refresh` koordinat atau literal true; QA dan gate workspace lulus. |
| **C3** | Adapter WindowController dan EventSink ke host Slint | `bloom-rust` + `bloom-qa` | `DONE` | `3320249` | C3a dan C3b menyediakan adapter event loop dan native HWND untuk dua window PoC. Producer/feature callbacks belum dihubungkan; koordinasi lifetime HWND tetap tanggung jawab pemanggil. |
| **C3a** | Adapter EventSink ke event loop Slint | `bloom-rust` + `bloom-qa` | `DONE` | `78296ae` | Meneruskan nama dan payload raw ke callback di event loop; C5 menambahkan router handler host. |
| **C3b** | Adapter WindowController ke native HWND | `bloom-rust` + `bloom-qa` | `DONE` | `3320249` | Registry HWND thread-safe dan operasi geometry, visibility, click-through, DPI; kontrol native dijalankan pada thread pemanggil. |
| **C4** | Lock settings lintas proses dan penyatuan path | `bloom-rust` + `bloom-qa` | `DONE` | `b053ab4` | Tauri dan Slint memakai `%APPDATA%/bloom/settings.json`; jalur lama dimigrasikan sekali dengan legacy source tetap utuh dan update berkoordinasi melalui sibling file lock. |
| **C5** | Dispatcher EventSink host Slint | `bloom-rust` + `bloom-qa` | `DONE` | `ff1cff7` | Router mendaftarkan handler berdasarkan nama event; payload raw diteruskan di event loop Slint, dengan fallback log untuk event yang belum didaftarkan. Tes headless membuktikan thread delivery dan tes error memeriksa propagasi enqueue. |
| **C6a** | Producer Alt+Tab melalui EventSink | `bloom-rust` + `bloom-qa` | `DONE` | `d9d53be` | Keyboard dan edge Alt+Tab mengirim `ShellEvent` melalui satu sink; overlay menerima hanya lima varian Alt+Tab dan mempertahankan handler UI bertipe tanpa dispatch ganda. |
| **C6b** | Producer mouse/edge dan shutdown hook | `bloom-rust` + `bloom-qa` | `DONE` | `8ef18ab` | Mouse hook memakai EventSink yang sama; thread membuat message queue sebelum siap, menerima `WM_QUIT`, melepas HHOOK pada thread pemilik, lalu di-join setelah `ui.run()` berhasil atau gagal. Kegagalan stop dilaporkan; OS membersihkan hook jika proses berakhir. |
| **C7** | Lifecycle host WindowController | `bloom-rust` + `bloom-qa` | `DONE` | `0392936`, `8761be1` | Host menunggu event loop Winit aktif lalu mencoba registrasi HWND pada 50/300/1000 ms; RAII guard membatalkan registrasi terbalik pada setup failure, error loop, dan exit normal. Tes dua HWND menguji operasi native secara independen. |
| **C8** | QA akhir dan penutupan Fase C | `bloom-qa` + `bloom-docs` | `DONE` | `2fcb364` | QA workspace/Tauri dan smoke Winit PASS; kedua HWND terdaftar dan guard melaporkan cleanup dua registrasi setelah event loop ditutup. C tetap memakai adapter panggilan HWND pada thread pemanggil sesuai batas C3b. |
| **D** | Port domain backend core/Win32 | `bloom-rust` + `bloom-qa` | `DONE` (software gate) | `37f6b87` | D1–D17 software gate lulus; D17 menutup audit command/shutdown dan QA workspace/Tauri. Smoke perangkat/desktop Windows tercatat terpisah dan masih pending. |
| **D1** | Pindahkan DTO MediaSessionItem ke ethra-core | `bloom-rust` + `bloom-qa` | `DONE` | `b867ace` | Satu DTO kanonis di core dengan re-export ke event dan Tauri; shape JSON dipertahankan. |
| **D2** | Pindahkan logger diagnostik ke ethra-core | `bloom-rust` + `bloom-qa` | `DONE` | `4edd5a1` | Wrapper Tauri menjaga API, lokasi log, panic hook, dan versi startup. |
| **D3** | Satukan AudioSessionInfo di ethra-core | `bloom-rust` + `bloom-qa` | `DONE` | `519721d` | Tipe audio core kini serializable; duplicate Tauri diganti re-export tanpa mengubah callers. |
| **D4** | Satukan WifiStatus di ethra-core | `bloom-rust` + `bloom-qa` | `DONE` | `56cf52a` | Tipe kanonis menjaga nullable field sebagai JSON null; callers memakai re-export. |
| **D5** | Satukan IntRect dengan ScreenRect | `bloom-rust` + `bloom-qa` | `DONE` | `0829b67` | Re-export `ScreenRect as IntRect` menjaga import Tauri dan bentuk JSON empat field; serialization dan round-trip test lulus. |
| **D6a** | DTO bersama tersisa: AppInfo dan VirtualDesktopInfo | `bloom-rust` + `bloom-qa` | `DONE` | `fba18d6` | Keduanya kanonis di ethra-core, Tauri tetap re-export path lama; tes JSON mengunci tuple hwnd sebagai array, nullable fields, profile omission, dan round-trip. |
| **D6b** | State host-independent display-control | `bloom-rust` + `bloom-qa` | `DONE` | `4f43cf3` | Brightness/volume/timestamp berada di `DisplayControlState`; Tauri memiliki singleton `Arc`, command dan worker berbagi clone; nilai host/native lain tetap di Tauri. |
| **D7** | Updater policy dan state | `bloom-rust` + `bloom-qa` | `DONE` | `084a9ca` | DTO hasil, state persisted, parsing tanggal UTC, aturan versi/umur/retry berada di core; Tauri tetap menangani plugin, IO, command, event, startup dan install. |
| **D8a** | Settings JSON document IO | `bloom-rust` + `bloom-qa` | `DONE` | `675dc8b` | API generic core mempertahankan arbitrary JSON, key asing, BOM, dan validasi sebelum replace; RawSettings string-map, path/migrasi, cache, dan transaction lock order tetap kompatibel. |
| **D8b** | Monitor/DPI dan audit primitives icon RGBA | `bloom-rust` + `bloom-qa` | `DONE` | `ebcaead` | Monitor/work-area dan raw RGBA sudah berada di ethra-win32; helper konversi DPI murni mengunci baseline 96 DPI. Pipeline WIC Base64 Tauri ditunda ke D16 demi kontrak Base64 lama dan batas file. |
| **D9a** | DTO Windows Notification | `bloom-rust` + `bloom-qa` | `DONE` | `1d3d0fc` | Alias publik mempertahankan path `notifications::WindowsNotification`; tes mengunci delapan field JSON dan payload raw `windows-notification-added`. Permission, listener, dan operasi WinRT tidak berubah. |
| **D9b1** | Cleanup listener di seluruh jalur shutdown | `bloom-rust` + `bloom-qa` | `DONE` | `7c62bcc` | Semua jalur Quit/Restart, updater, console-control dan Exit melepas token sebelum cleanup taskbar/AppBar; stop idempoten dan pemanggil bersamaan menunggu unregister selesai. |
| **D9b2** | Layanan domain notifikasi WinRT | `bloom-rust` + `bloom-qa` | `DONE` | `60f1412` | `WindowsNotificationService` bebas Tauri memakai EventSink typed; permission/list/clear/remove/open, parsing dan listener terpisah di ethra-win32. Gate workspace 66 tes dan Tauri 54 tes (1 ignored) lulus. |
| **D9b3** | Adapter command Tauri Notifications | `bloom-rust` + `bloom-qa` | `DONE` | `051bb79` | Commands mempertahankan signature, status, error dan payload; satu service diinisialisasi saat setup, permission diminta di main thread, semua shutdown memakai pemilik listener yang sama. |
| **D10a** | DTO Wi-Fi kanonis di ethra-core | `bloom-rust` + `bloom-qa` | `DONE` | `b881a3f` | DTO dan field tetap; path Tauri dire-export; JSON nullable tetap null. Workspace 67 tes, check/Clippy, Tauri check, targeted rustfmt, dan diff-check PASS. |
| **D10b** | Layanan WLAN dan watcher ber-owner | `bloom-rust` + `bloom-qa` | `DONE` | `83038fb` | Scan/connect/profile/IP/VPN dipindah ke Win32; EventSink mempertahankan event null. QA menemukan race stop/connect; Fase 3B menyelaraskan gate dan QA ulang PASS. Smoke test perangkat nyata masih diperlukan. |
| **D10c1** | Watcher WLAN host-ownable | `bloom-rust` + `bloom-qa` | `DONE` | `d0ac6ac` | Handle WLAN menjadi token opaque yang Send-safe; ownership tetap tunggal dan disinkronkan. Compile-time test mengunci `WifiNotificationWatcher: Send + Sync`; QA PASS. |
| **D10c2** | Adapter Wi-Fi Tauri dan shutdown watcher | `bloom-rust` + `bloom-qa` | `DONE` | `ecb47cb` | Enam command dan `spawn_blocking` kompatibel; EventSink meneruskan payload raw/null. Watcher dihentikan sebelum cleanup pada Ctrl+C, tray, Quit/Restart, updater dan Exit fallback. Smoke adapter Wi-Fi nyata masih diperlukan. |
| **D11a** | Ekstraksi layanan radio WinRT bersama | `bloom-rust` + `bloom-qa` | `DONE` | `a618302` | Helper get/set Radio berpindah ke `ethra-win32::radio`; Wi-Fi/Bluetooth mempertahankan signature command, `spawn_blocking`, penanganan error dan perilaku radio yang tidak ditemukan. QA independen: workspace 80 tes dan Tauri 47 lulus/1 ignored; 13 warning Clippy Tauri lama di luar file radio. Smoke perubahan state pada perangkat Windows belum dilakukan. |
| **D11b1** | Prasyarat dependency Bluetooth WinRT | `bloom-rust` + `bloom-qa` | `DONE` | `66dd4ac` | Fitur Windows Bluetooth/Enumeration/FunctionDiscovery/KernelStreaming/Shell PropertiesSystem dan `windows-collections 0.3.2` ditambahkan ke workspace crate dan lockfile Tauri. Workspace 80 tes; Tauri 47 lulus/1 ignored; Clippy memiliki 13 warning lama di luar perubahan ini. Implementasi layanan Bluetooth tetap D11b2. |
| **D11b2** | Layanan Bluetooth native dan lifecycle operasi | `bloom-rust` + `bloom-qa` | `DONE` | `e717c9b` | Service Win32 menerima EventSink, menangani list/audio connect/disconnect/discovery/pair/respond/unpair, memiliki watcher paired/discovery dan stop idempoten yang menolak operasi baru, membatalkan jawaban pairing dan drain callback/operasi aktif. Workspace 87 tes (32 Win32); Tauri 47 lulus/1 ignored; 13 warning Clippy Tauri lama. Tauri masih memakai implementasi lama sampai D11c; smoke perangkat Bluetooth belum dilakukan. |
| **D11c** | Adapter command Bluetooth Tauri | `bloom-rust` + `bloom-qa` | `DONE` | `fb6eb02` | Adapter singleton `Arc<BluetoothService>` meneruskan nama/payload EventSink raw; enam command dan `spawn_blocking` tetap, `BtDevice` path lama dire-export. Setup memulai watcher asynchronously; kegagalan dicatat tanpa membatalkan setup. QA audit enam IPC declaration/registration/frontend arguments; workspace 87 tes, Tauri 45 lulus/1 ignored; smoke perangkat fisik masih perlu. Stop pada semua shutdown path dijadwalkan D11d. |
| **D11d** | Shutdown Bluetooth sebelum cleanup taskbar/AppBar | `bloom-rust` + `bloom-qa` | `DONE` | `5cd71c3` | Stop berurutan di console-control, tray Quit/Restart, helper command Quit/Restart, updater before-exit dan RunEvent Exit fallback; no-op sebelum init/idempoten, error dicatat dan cleanup berlanjut. Exit fallback juga unregister AppBar sebelum restore taskbar; urutan Wi-Fi→Notifications dipertahankan. Workspace 87 tes, Tauri 45 lulus/1 ignored; smoke Bluetooth fisik belum dilakukan. |
| **E** | Design system Slint untuk Settings | `bloom-frontend` | `DONE` | `bdf4ac3`, `c77c6ea` | Token dan kontrol reusable selesai; theme mendukung light/dark/custom/adaptive serta accent, text, opacity, saturation/brightness, performance dan scale. |
| **F** | Migrasi Settings window dan bridge | `bloom-rust` + `bloom-frontend` | `DONE` | `c77c6ea` | Enam tab; catalog membaca 71 setting editable dari `SETTINGS.md`; store, reload eksternal, import/export/reset, autostart dan About host terhubung. Tauri tetap host produksi. |
| **G** | Lengkapi Overlay dan integrasi native | `bloom-rust` + `bloom-frontend` | `DONE` | `9876b97`, manual smoke 2026-12-17 | Sidecar tetap diluncurkan Tauri; fitur Overlay/bridge dan shutdown terhubung; visual/runtime/native smoke dikonfirmasi PASS oleh user. |
| **H** | QA independen dan finalisasi docs | `bloom-qa` + `bloom-docs` | `DONE` | `c77c6ea`, `9876b97`, manual smoke 2026-12-17 | QA software PASS dan user mengonfirmasi kelompok smoke Overlay, lifecycle, dan domain native PASS; #003 selesai dan Notch #002 dapat dimulai. |

### 2026-12-14 — Plan #006 LITE — Remediasi layout dan smoke Settings Windows

- **Rencana:** 1) telusuri kategori model dan repeater Slint, 2) perbaiki clipping/spacer dan verifikasi enam tab pada Windows dengan APPDATA fixture, 3) rekam checklist yang lulus dan sisa smoke native.
- **Akar masalah:** Repeater membuat semua baris tetap berada dalam `VerticalLayout`; `visible: false` tidak menghapus ruang baris maupun spacing. `ScrollView.content-height` juga dipatok sama dengan viewport, sehingga konten panjang tidak dapat digulir.
- **Perbaikan:** `SettingsEntryRow` sekarang memiliki state `active`, tinggi nol untuk kategori lain, dan repeater dibungkus layout tanpa spacing; jarak hanya ditambahkan pada baris aktif. Tinggi konten ScrollView dibiarkan mengikuti isi.
- **Smoke PASS:** build terbaru `ethra-app.exe` dengan APPDATA fixture terisolasi menampilkan General, Appearance, Notch, Dock, Overlays, About; scroll Appearance sampai bagian bawah; About menampilkan Auto update dan View Releases; edit Theme color menunjukkan “Setting saved.” dan `settings.json` fixture berisi string `"bloom-theme-color":"#102030"`. Nilai settings pengguna tidak disentuh.
- **Percobaan ulang 2026-12-14:** `ethra-overlay.exe --perf-smoke` dijalankan langsung dengan APPDATA fixture; CUA `listWindows()` tetap tidak menemukan HWND dan stdout/stderr kosong. `src-tauri/target/debug/bloom.exe` dijalankan langsung dua kali (window style hidden dan normal); kedua proses keluar dengan exit code 0, tetapi tidak ada jendela Bloom di CUA dan proses tidak tersisa. Percobaan `bun run tauri dev` sebelumnya berhenti dengan child exit code 255 dan log `Failed to start Bluetooth watchers: Bluetooth service is stopped`; ini tercatat bersamaan dengan shutdown, belum terbukti sebagai penyebab host berhenti. Overlay visual, host dan lifecycle tidak dinyatakan PASS.
- **QA:** QA independen PASS — `cargo check --locked --workspace`, `cargo test --locked --workspace` (15 `ethra-app`, 58 `ethra-core`, 52 `ethra-win32`), serta `git diff --check`.
- **Status saat itu:** seluruh smoke di atas masih pending pada 2026-12-14; hasil konfirmasi manual user yang menutup gate dicatat pada pembaruan 2026-12-17 di bagian akhir dokumen.

### 2026-12-14 — Plan #007 LITE — Menjalankan host Slint tanpa Tauri

- **Rencana:** 1) periksa CLI host Slint standalone, 2) jalankan Settings Slint dan Overlay perf smoke tanpa Tauri, 3) catat hasil runtime dan batas visual.
- **Settings PASS:** `cargo run --locked -p ethra-app -- --settings` membuka proses `ethra-app.exe` dan jendela `Bloom Settings`; enam tab Settings tampil tanpa host Tauri.
- **Overlay parsial:** `cargo run --locked -p ethra-overlay -- --perf-smoke` memulai `ethra-overlay.exe` lalu keluar dengan exit code `0`. `sky.list_apps()` dan `sky.list_windows()` tidak menemukan HWND Overlay, sehingga visual/interaksi belum dapat dinyatakan PASS.
- **Batas:** `bun run tauri dev` dengan `ETHRA_SLINT_OVERLAY=1` masih berhenti dengan `Failed to start Bluetooth watchers: Bluetooth service is stopped` dan script exit code `255`. Sidecar hybrid, lifecycle, taskbar/AppBar, tray, dan domain native tetap pending; #003 belum selesai. File settings pengguna tidak diubah.

## 3. Log Progres & Debugging

### 2026-12-12 — Fase A1 — Sinkronisasi arsitektur aktual (`Orchestrator`)
- **File:** `docs/slint-migration-plan.md`, `docs/code-inventory.md`, `implementation_plan-003-prerequisites.md`.
- **Temuan/Debug:** Repo menjalankan workspace `ethra-core`, `ethra-win32`, `ethra-overlay`; belum memiliki `ethra-app`. `src-tauri` masih meng-host proses `ethra-overlay`. Key settings lama tetap berprefix `bloom-*`.
- **Verifikasi:** Review dokumen dan struktur Cargo; `cargo check --workspace` PASS, `git diff --check` bersih. **Commit:** `1c543f7`.

### 2026-12-12 — Fase A2 — Scaffold host Slint (`bloom-rust`)
- **File:** `Cargo.toml`, `Cargo.lock`, `crates/ethra-app/Cargo.toml`, `crates/ethra-app/src/main.rs`.
- **Temuan/Debug:** `ethra-app` membuka window Slint mandiri; tidak mengambil alih taskbar/AppBar dan tidak mengubah lifecycle sidecar Tauri.
- **Verifikasi:** `cargo check --workspace` PASS, `git diff --check` bersih. **Commit:** `a8c5955`.

### 2026-12-12 — Fase B1 — PoC window transparency (`bloom-rust`)
- **File:** `crates/ethra-app/Cargo.toml`, `crates/ethra-app/build.rs`, `crates/ethra-app/src/main.rs`, `ui/windows/poc.slint`.
- **Temuan/Debug:** Renderer Winit/software dipilih eksplisit; HWND overlay diatur setelah window tercipta; posisi awal pre-show sebelumnya diabaikan. CUA menunjukkan kedua surface dan alpha, serta klik diteruskan ke tombol di bawah hanya saat click-through aktif.
- **Verifikasi:** `cargo check --workspace`, `cargo clippy --workspace --all-targets`, `git diff --check` PASS; inspeksi manual Windows PASS untuk transparency dan dua mode hit-test. **Commit:** `a8b6bff` (host code), `92bc6f9` (lock/work log).

### 2026-12-12 — Fase B2a1 — Mica host (`bloom-rust`)
- **File:** `crates/ethra-app/Cargo.toml`, `crates/ethra-app/src/main.rs`, `Cargo.lock`.
- **Temuan/Debug:** DWM Mica diterapkan setelah HWND control tersedia dengan `DWMWA_SYSTEMBACKDROP_TYPE` dan `DWMSBT_MAINWINDOW`; pengulangan setelah 50/300/1000 ms menangani timing pembuatan HWND.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, dan `git diff --check` PASS. Inspeksi desktop Windows memperlihatkan backdrop Mica/transparansi di belakang host. **Commit:** `fa817ac`.

### 2026-12-12 — Fase B2a2 — Drag window frameless (`bloom-rust`)
- **File:** `crates/ethra-win32/src/window.rs`, `crates/ethra-app/src/main.rs`, `ui/windows/poc.slint`.
- **Temuan/Debug:** `WindowMoveArea` pada PoC tidak memindahkan window saat diuji. Fallback `begin_window_drag` memanggil `ReleaseCapture` lalu `WM_NCLBUTTONDOWN/HTCAPTION`; drag menggeser host sekitar 100×90 px dan tombol tetap interaktif.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `git diff --check`, serta inspeksi manual Windows PASS. **Commit:** `fa817ac`.

### 2026-12-12 — Fase B2b — Tray icon dan menu Slint (`bloom-rust`)
- **File:** `crates/ethra-app/Cargo.toml`, `crates/ethra-app/src/main.rs`, `Cargo.lock`.
- **Implementasi:** Menambahkan tray icon dengan menu `Show Controls` dan `Quit PoC`; event menu dijadwalkan ke event loop Slint, dan handle tray dipertahankan selama event loop berjalan.
- **Verifikasi awal:** Build dan Clippy lulus. Catatan sebelumnya bahwa ikon terlihat belum dapat diulangi dalam run sandbox.
- **Status:** `IN_PROGRESS`; pemeriksaan berikutnya dilanjutkan pada 2026-12-13.

### 2026-12-13 — Fase B2b — Diagnosis integritas dan validasi tray (`Orchestrator` + `bloom-rust` + `bloom-qa`)
- **Temuan/RCA:** `whoami /groups` menunjukkan terminal sandbox berada pada `Low Mandatory Level`. PoC dari sandbox mencatat `Access is denied (os error 5)` saat memeriksa update tray; sumber Windows `tray-icon` mengabaikan kegagalan awal `Shell_NotifyIconW(NIM_ADD)`. UIPI memblokir komunikasi dari proses berintegritas rendah ke Explorer.
- **Perubahan:** `crates/ethra-app/src/main.rs` kini memeriksa hasil registrasi lewat `TrayIcon::set_icon`; jika gagal, ia mencatat error dan mencoba membangun ulang tray sekali tanpa menutup jendela PoC.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (4 lulus), dan `git diff --check` PASS. Run medium-integrity mencatat `Tray icon registration verified`; user mengonfirmasi ikon tampil dan menu `Show Controls`/`Quit PoC` berhasil.
- **Status:** `DONE`; checkpoint `01b9224`.

### 2026-12-13 — Fase B3 — RGBA, font dan software renderer (`bloom-rust` + `bloom-frontend` + `bloom-qa`)
- **File:** `crates/ethra-app/build.rs`, `crates/ethra-app/src/main.rs`, `ui/windows/poc.slint`, `ui/assets/fonts/Syne-Variable.ttf`, `ui/assets/fonts/OFL.txt`.
- **Implementasi:** Compiler Slint meng-embed resource untuk software renderer. PoC membuat sample RGBA 32×24 dengan alpha berbeda per pixel, mengubahnya menjadi `SharedPixelBuffer<Rgba8Pixel>` lalu menampilkan `Image`; UI memakai font variable Syne lokal dengan lisensi OFL.
- **Verifikasi:** `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (4 lulus), dan `git diff --check` PASS. Inspeksi visual window Controls menunjukkan font dan gradasi sample RGBA tampil. Mica telah diverifikasi pada B2a.
- **Status:** `DONE`; checkpoint `9c27f22`.

### 2026-12-13 — Fase C1 — Settings store kompatibel (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/settings.rs`.
- **Implementasi:** Menambahkan raw-map API untuk load/write/update settings di `%APPDATA%/bloom/settings.json`. API mempertahankan key `bloom-*` yang tidak dikenal projection `EthraSettings`, menormalkan nilai scalar lama ke string, menghapus UTF-8 BOM, memakai temp file atomik, dan menolak overwrite bila file saat ini malformed. `update_raw_settings` menyerialkan read-modify-write antar-thread dalam proses.
- **Verifikasi:** QA independen PASS; `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (9 `ethra-core` + 1 `ethra-win32` lulus), dan `git diff --check` PASS. Enam test baru mencakup unknown-key round-trip, BOM, file hilang, malformed refusal, serialisasi string dan concurrent update.
- **Batas diketahui:** Mutex belum menyerialkan proses Tauri dan Slint satu sama lain; untuk update parsial gunakan `update_raw_settings`, sedangkan `write_raw_settings` mengganti seluruh map.
- **Status:** `DONE`; checkpoint `24474d9`.

### 2026-12-13 — Fase C2a — Event inti dan kontrak kendali window (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/{events.rs,types.rs,window.rs,lib.rs}`.
- **Implementasi:** Menambahkan `ShellEvent` dan DTO typed untuk 10 event inti, nama event stabil, `EventSink: Send + Sync`, `WindowId`, `WindowControlError`, dan `WindowController` untuk geometry, show/hide, click-through, HWND opsional, serta skala monitor. DTO media, volume, brightness dan settings disamakan dengan payload Tauri; caller Tauri belum dialihkan.
- **Verifikasi:** QA independen PASS; `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (14 lulus), `git diff --check` PASS.
- **Batas diketahui:** Katalog belum mencakup semua event 31+; belum ada runtime adapter. Adapter harus memakai `event_name()` dan `payload()` agar hanya payload variant yang dikirim, sesuai bentuk event Tauri.
- **Status:** `DONE`; checkpoint `532db39`.

### 2026-12-13 — Fase C2b1 — Event interaksi sederhana (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/events.rs`.
- **Implementasi:** Menambahkan 13 event Tauri untuk visibility, dock maximized, edge hover/pointer, notch close/trigger, dock outside click, installed apps dan system accent. `event_name()` mempertahankan nama event lama; `payload()` menghasilkan nilai raw (`bool`, `null` unit, `String`) tanpa enum envelope. Settings changed wajib string, external changed nullable.
- **Verifikasi:** QA independen PASS; `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (15 core + 1 win32 lulus), `git diff --check` PASS. Audit emitter Tauri mengonfirmasi nama dan payload; belum ada adapter/runtime caller.
- **Status:** `DONE`; checkpoint `586aa2a`.

### 2026-12-13 — Fase C2b2a — Event Alt+Tab dan Shelf (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/{events.rs,alttab.rs}`.
- **Implementasi:** Menambahkan 5 event Alt+Tab (`open/cycle/confirm/close/edge-hover`) dan 3 event Shelf (`drag-enter/leave/drop`). Payload Alt+Tab memakai mode/source snake_case; payload Shelf typed untagged files/text mempertahankan posisi `{x,y}` hanya saat enter. `ShellEvent::payload()` menghasilkan JSON inner payload yang cocok dengan Tauri.
- **Verifikasi:** QA independen PASS; `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (17 core + 1 win32 lulus), dan `git diff --check` PASS. Runtime event bridge belum tersambung.
- **Status:** `DONE`; checkpoint `678d0c9`.

### 2026-12-13 — Fase C2b2b — Event Bluetooth, notifikasi dan updater (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/events.rs`.
- **Implementasi:** Menambahkan payload typed untuk `bluetooth-nearby` (array device), `bluetooth-pairing-request` (kind lowercase dan PIN nullable), `windows-notification-added` (DTO delapan field), `windows-notification-removed` (ID numerik), `update-available` (field opsional dihilangkan saat kosong), dan `auto-update-status` (checking/downloading/installing/done dengan progress opsional).
- **Verifikasi:** QA independen cocokkan event name dan bentuk JSON terhadap emitter Tauri serta listener/type TypeScript; tidak ditemukan mismatch. `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (20 `ethra-core` + 1 `ethra-win32`, 21 lulus), dan `git diff --check` PASS.
- **Batas diketahui:** Belum ada konstruksi produksi `ShellEvent` atau adapter yang meneruskan event ke Slint; validasi ini mencakup kontrak dan serialisasi saja. Tiga event lain (`splash-done`, `weather-refresh`, `dock-win-number`) masih belum dipetakan.
- **Status:** `DONE`; checkpoint `57facf2`.

### 2026-12-13 — Fase C2b2c — Event splash, dock shortcut dan refresh cuaca (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/events.rs`.
- **Implementasi:** Menambahkan `splash-done` sebagai event unit/null, `dock-win-number` dengan index slot numerik `u8`, dan `weather-refresh` dengan payload koordinat `{lat, lon}` atau boolean `true`.
- **Verifikasi:** QA independen mencocokkan payload dengan emit/listen di Tauri dan TypeScript. `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (22 `ethra-core` + 1 `ethra-win32`, 23 lulus), dan `git diff --check` PASS.
- **Batas diketahui:** Katalog kini mencakup 40 event, tetapi belum ada production adapter yang mem-forward `ShellEvent` ke Slint; QA menguji kontrak serialisasi, bukan runtime delivery.
- **Status:** `DONE`; checkpoint kode `6465d1c`, dokumentasi `lihat commit berikutnya`.

### 2026-12-13 — Fase C3a — Adapter EventSink ke host Slint (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-app/{Cargo.toml,src/main.rs,src/event_sink.rs}`, `Cargo.lock`.
- **Implementasi:** `SlintEventSink` mengubah `ShellEvent` menjadi nama event dan payload raw, lalu menjadwalkan dispatcher `Send + Sync` melalui `slint::invoke_from_event_loop`; kegagalan enqueue dikembalikan sebagai `EventSinkError`. Host PoC memasang callback logger untuk membuktikan titik integrasi.
- **Verifikasi:** QA statis dan workspace gate PASS: `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (23 lulus), `git diff --check` PASS.
- **Batas diketahui:** Tidak ada producer produksi yang memanggil sink dan belum ada handler domain Slint; callback saat ini hanya log. `WindowController` host adapter belum dibuat.
- **Status:** `DONE`; checkpoint `78296ae`.

### 2026-12-13 — Fase C3b — Adapter WindowController ke Win32 HWND (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/{src/lib.rs,src/window.rs,src/window_controller.rs}`, `crates/ethra-app/src/main.rs`.
- **Implementasi:** `Win32WindowController` memetakan `WindowId` ke HWND lewat `RwLock`, memvalidasi handle dan mencegah ID/handle duplikat, menyediakan unregister, serta mengimplementasikan get/set rect, show/hide, click-through, HWND dan DPI factor. Host mendaftarkan `controls`/`overlay` setelah tampil dan melepas registrasi sesudah event loop normal berakhir.
- **Verifikasi:** QA independen `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (22 `ethra-core` + 4 `ethra-win32`, 26 lulus), dan `git diff --check` PASS; perbaikan warning `ShowWindow` diverifikasi ulang dengan Clippy/test.
- **Batas diketahui:** operasi Win32 dijalankan pada thread pemanggil, bukan dimarshalkan ke thread pemilik window. IsWindow dan penggunaan HWND tidak atomik terhadap teardown/reuse; caller harus menyelaraskan lifetime dan melakukan unregister sebelum penghancuran window. Koordinat GetWindowRect/SetWindowPos bergantung DPI awareness thread.
- **Status:** `DONE`; checkpoint `3320249`.

### 2026-12-13 — Fase D1 — DTO MediaSessionItem ke ethra-core (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/{types.rs,events.rs,lib.rs}`, `src-tauri/{Cargo.toml,Cargo.lock,src/types.rs}`.
- **Implementasi:** Memindahkan `MediaSessionItem` ke definisi kanonis `ethra_core::types`, mempertahankan path `ethra_core::events::MediaSessionItem` dan `src_tauri::types::MediaSessionItem` lewat re-export, serta menambahkan dependency lokal `ethra-core` ke host Tauri. DTO lain tidak disentuh.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (27 tes), `src-tauri cargo check --locked`, serialization shape test, dan `git diff --check` PASS.
- **Status:** `DONE`; checkpoint `b867ace`.

### 2026-12-13 — Fase D2 — Logger diagnostik ke ethra-core (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/{diagnostics.rs,lib.rs}`, `src-tauri/src/diagnostics.rs`.
- **Implementasi:** Logger core menerima path dari host; wrapper Tauri tetap menentukan `%LOCALAPPDATA%/com.sehaz.bloom/diagnostics.log`, menjaga `initialize()`/`record()`, chaining panic hook, dan versi startup dari package Tauri. Format record, sanitasi/truncation, bounded lock, dan rotasi 1 MiB dipertahankan.
- **Verifikasi:** QA independen PASS; workspace check/Clippy, test (30 lulus: 26 `ethra-core` + 4 `ethra-win32`), `src-tauri cargo check --locked`, dan `git diff --check` PASS.
- **Status:** `DONE`; checkpoint `4edd5a1`.

### 2026-12-13 — Fase D3 — AudioSessionInfo kanonis di ethra-core (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/audio.rs`, `src-tauri/src/types.rs`.
- **Implementasi:** Menghapus DTO audio duplikat di Tauri, memakai tipe yang sudah digunakan ethra-win32/overlay, menambahkan derive `Serialize`, dan mempertahankan API Tauri melalui re-export.
- **Verifikasi:** QA independen cocokkan lima field, tipe dan bentuk JSON; workspace check/Clippy, test (31 lulus: 27 `ethra-core` + 4 `ethra-win32`), Tauri check locked, dan diff-check PASS.
- **Status:** `DONE`; checkpoint `519721d`.

### 2026-12-13 — Fase D4 — WifiStatus kanonis di ethra-core (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/types.rs`, `src-tauri/src/types.rs`.
- **Implementasi:** Memindahkan `WifiStatus` ke core dan menjaga import lama lewat re-export Tauri. Field `enabled`, `connected`, `ssid`, `ip`, `vpn` dan perilaku `Option` dipertahankan.
- **Verifikasi:** QA independen mencocokkan callers dan JSON null; workspace check/Clippy, test (32 lulus: 28 `ethra-core` + 4 `ethra-win32`), Tauri check locked, dan diff-check PASS.
- **Status:** `DONE`; checkpoint `56cf52a`.

### 2026-12-13 — Fase D5 — IntRect kanonis di ethra-core (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/types.rs`, `src-tauri/src/types.rs`.
- **Implementasi:** `ScreenRect` kini menjadi tipe kanonis untuk geometri empat field; Tauri mengekspor ulangnya sebagai `IntRect` agar jalur import dan payload command tetap kompatibel. Tes memastikan bentuk JSON dan round-trip deserialisasi.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (33 lulus), Tauri check locked, dan `git diff --check` PASS. Tidak ada perubahan IPC, event, setting, atau perilaku window.
- **Status:** `DONE`; checkpoint `0829b67`.

### 2026-12-13 — Fase C4 — Settings bersama lintas proses (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/settings.rs`, `src-tauri/src/utils.rs`, `src-tauri/src/commands.rs`.
- **Implementasi:** Menambahkan RAII OS file lock pada file sibling persisten; raw-map core dan Tauri save/import/reset/export/watcher memakai lock yang sama dan path kanonis `%APPDATA%/bloom/settings.json`. Migrasi dari `app_config_dir` lama berlangsung sekali, mempertahankan file sumber, menggabungkan key yang hilang, dan memberi prioritas pada nilai kanonis.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (38 lulus), Tauri check/test (55 lulus, 1 ignored), dan `git diff --check` PASS. Malformed legacy diabaikan jika canonical valid; bila canonical rusak, migrasi menolak perubahan dan file lama tetap utuh.
- **Status:** `DONE`; checkpoint `b053ab4`.

### 2026-12-13 — Fase C5 — Dispatcher EventSink host Slint (`bloom-rust` + `bloom-qa`)
- **File:** `Cargo.lock`, `crates/ethra-app/Cargo.toml`, `crates/ethra-app/src/event_sink.rs`, `crates/ethra-app/src/main.rs`.
- **Implementasi:** Mengganti callback logger PoC dengan router host yang mendaftarkan handler berdasarkan nama event, menolak nama kosong/duplikat, dan memberi perilaku eksplisit untuk event belum terdaftar. Nama serta payload `ShellEvent` tetap raw dan tidak berubah.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (42 tes), Tauri check locked, dan `git diff --check` PASS. Tes backend Slint headless mengirim event dari worker dan memastikan handler berjalan pada thread event loop; tes terpisah menguji propagasi error enqueue.
- **Status:** `DONE`; checkpoint `ff1cff7`.

### 2026-12-13 — Fase C6a — Producer Alt+Tab melalui EventSink (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/events.rs`, `crates/ethra-win32/src/alttab.rs`, `crates/ethra-overlay/src/bridge/alttab.rs`.
- **Implementasi:** Menambahkan konversi dua arah untuk lima varian `AltTabEvent`/`ShellEvent`; keyboard hook memakai `EventSink`, sementara bridge Overlay memvalidasi varian, mempertahankan dispatcher UI yang ada, dan mengarahkan callback mouse ke sink yang sama. Error enqueue/konversi dicatat tanpa panic.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (43 tes) dan `git diff --check` PASS. Semua nama dan payload raw Alt+Tab diperiksa; tidak ada jalur dispatch ganda atau dependency `AppHandle` pada producer.
- **Status:** `DONE`; checkpoint `d9d53be`.

### 2026-12-13 — Fase C6b — Producer mouse/edge dan shutdown hook (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/alttab.rs`, `crates/ethra-win32/src/mouse.rs`, `crates/ethra-overlay/src/bridge/alttab.rs`, `crates/ethra-overlay/src/main.rs`.
- **Implementasi:** Kedua hook kini menerima EventSink yang sama. Hook thread menunggu message queue dan instalasi berhasil sebelum melaporkan siap; handle memiliki shutdown eksplisit via `WM_QUIT`, unhook pada thread pemilik, dan join. Bridge memiliki kedua handle dan menutupnya setelah `ui.run()` selesai maupun gagal; kegagalan pengiriman stop dikembalikan sebagai error, dengan retry best-effort pada Drop.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (43 tes) dan `git diff --check` PASS. Hook belum diuji interaktif di desktop Windows; jalur API stop/unhook ditinjau statis dan oleh compiler.
- **Batas diketahui:** Bila `PostThreadMessageW` gagal berulang ketika thread masih hidup, shutdown melaporkan error dan retry Drop dapat tetap gagal; thread terlepas saat proses berakhir, lalu Windows membersihkan hook.
- **Status:** `DONE`; checkpoint `8ef18ab`.

### 2026-12-13 — Fase C7 — Lifecycle host WindowController (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-app/src/main.rs`, `crates/ethra-win32/src/window_controller.rs`.
- **Implementasi:** Menambahkan RAII registration guard yang mencatat hanya HWND berhasil, melepas registrasi dalam urutan terbalik, dan mencoba ulang cleanup saat Drop. Smoke awal menemukan HWND belum tersedia sebelum event loop Winit dimulai; host kini mencoba registrasi pada callback event loop aktif dengan retry terbatas 50/300/1000 ms. Cleanup eksplisit dijalankan setelah event loop baik sukses maupun error; error loop tetap menjadi error utama.
- **Verifikasi:** Tes native dua HWND lulus untuk geometri, visibility, click-through, duplikasi dan unregister. Smoke Winit menampilkan Controls, memastikan kedua HWND terdaftar serta overlay click-through aktif, lalu controlled event-loop quit mencatat cleanup dua registrasi dan proses keluar 0. QA akhir workspace/Tauri PASS.
- **Batas diketahui:** Fault injection untuk register/unregister/cleanup failure dan klik menu tray Quit tidak diuji. Operasi HWND tetap dijalankan di thread pemanggil dan terikat konteks DPI thread.
- **Status:** `DONE`; checkpoint `0392936` + remediation `8761be1`.

### 2026-12-13 — Fase C8 — QA akhir dan penutupan Fase C (`bloom-qa` + `bloom-docs`)
- **Cakupan:** Audit C4–C7, seluruh kontrak 40 event, settings bersama, producer, hook shutdown dan registrasi dua HWND.
- **Verifikasi:** Independent QA PASS; `cargo check --workspace --locked`, `cargo clippy --workspace --all-targets --locked`, `cargo test --workspace --locked` (44 tes), `src-tauri cargo check --locked`, `src-tauri cargo test --locked` (55 passed, 1 ignored), dan `git diff --check` PASS. Smoke host Winit membuktikan registrasi/cleanup HWND setelah event loop aktif.
- **Batas diketahui:** Malformed canonical settings file mencegah migrasi sambil menjaga kedua file; jika stop-message hook gagal berulang, thread dapat hidup sampai proses exit. Operasi HWND tetap caller-thread/DPI-context-bound.
- **Status:** `DONE`; checkpoint docs `2fcb364`.

### 2026-12-13 — Fase D6a — DTO bersama AppInfo dan VirtualDesktopInfo (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/types.rs`, `src-tauri/src/types.rs`.
- **Implementasi:** Memindahkan kedua DTO ke tipe kanonis core sambil menjaga re-export Tauri. Derive, urutan field, serta atribut Serde tetap sama.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (46 tes), Tauri check locked, dan `git diff --check` PASS. Shape populated/absent, tuple-list HWND, nullable fields, profile omission dan round-trip diuji.
- **Status:** `DONE`; checkpoint `fba18d6`.

### 2026-12-13 — Fase D6b — State display-control host-independent (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/types.rs`, `src-tauri/src/state.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/services.rs`.
- **Implementasi:** Memindahkan cache brightness, volume, dan timestamp ke `DisplayControlState` tanpa global di core. Singleton `Arc` dimiliki adapter Tauri selama proses; command dan worker menggunakan clone yang sama. Default 50/50/0 serta `Relaxed` ordering dipertahankan; state Tauri/Win32 lainnya tidak berubah.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (49 tes), Tauri check locked, dan `git diff --check` PASS. Tes mencakup nilai awal, pembagian update antar clone `Arc`, dan independensi timestamp.
- **Status:** `DONE`; checkpoint `4f43cf3`.

### 2026-12-13 — Fase D7 — Updater policy dan state (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/updater.rs`, `crates/ethra-core/src/lib.rs`, `src-tauri/src/updater.rs`.
- **Implementasi:** Memindahkan DTO hasil dan state persisted, konversi hasil, kecocokan versi, kebijakan umur rilis/retry, parser RFC3339 UTC dan tes murni ke core. Re-export Tauri mempertahankan path result lama; plugin, penyimpanan file, command, event, startup, dan install tetap di Tauri.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (55 tes), Tauri check locked, dan `git diff --check` PASS. Tes mengunci JSON, default legacy, cutoff umur/retry, timezone UTC, dan quirks parser lama.
- **Status:** `DONE`; checkpoint `084a9ca`.

### 2026-12-13 — Fase D8a — Settings JSON document IO (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/settings.rs`, `src-tauri/src/utils.rs`.
- **Implementasi:** Menambahkan API core generik untuk map `String -> serde_json::Value`, terpisah dari RawSettings yang menjaga kebijakan key `bloom-*` dan normalisasi scalar. Wrapper Tauri mempertahankan signature/pesan error; cache, migrasi/path, dan transaction tetap di host. Semua penulis produksi memegang mutex proses lalu OS file lock; API writer tidak mengambil lock kedua.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (59 tes), Tauri check locked, dan `git diff --check` PASS. Tes mencakup nested/unknown values, BOM, missing/malformed file, atomic replace/error cleanup, dan wrapper round-trip.
- **Status:** `DONE`; checkpoint `675dc8b`.

### 2026-12-13 — Fase D8b — Monitor/DPI dan audit primitives icon RGBA (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/window_controller.rs`.
- **Temuan/implementasi:** `get_monitor_rect`, work-area positioning, `GetDpiForWindow`, serta icon `RgbaImageData` sudah berada di `ethra-win32`; pilihan monitor berbasis `tauri::Monitor` tetap adapter host. Ekstraksi WIC PNG Base64 di `utils.rs` masih dipakai commands/dock extras/Shelf dan tidak dipindah pada subfase ini; dicatat untuk D16 command slices. Helper murni `dpi_to_scale_factor` mempertahankan pembagian baseline 96 dan error untuk DPI nol.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (60 tes), Tauri check locked, dan `git diff --check` PASS. Tes helper mencakup DPI 0/96/144/192.
- **Status:** `DONE`; checkpoint `ebcaead`.

### 2026-12-13 — Fase D9a — Konsolidasi DTO notifikasi (`bloom-rust` + `bloom-qa`)
- **File:** `src-tauri/src/notifications.rs`.
- **Implementasi:** Mengganti DTO lokal dengan re-export publik `ethra_core::events::WindowsNotificationPayload as WindowsNotification`, mempertahankan path tipe lama. Tes memastikan delapan field serialisasi dan nama/payload raw `ShellEvent::WindowsNotificationAdded` sama.
- **Batas subfase:** Permission, list/clear/remove/open, listener WinRT, dan emisi tetap tidak berubah pada D9a. Teardown listener kini selesai di D9b1; ekstraksi layanan WinRT dan adapter host tetap dikerjakan pada D9b2–D9b3.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (60 tes), `src-tauri cargo check --locked`, rustfmt target, dan `git diff --check` PASS.
- **Status:** `DONE`; checkpoint `1d3d0fc`.

### 2026-12-13 — Fase D9b1 — Teardown listener notifikasi (`bloom-rust` + `bloom-qa`)
- **File:** `src-tauri/src/notifications.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/main.rs`, `src-tauri/src/updater.rs`.
- **Implementasi:** Listener memiliki lifecycle stop permanen, unregister token idempoten di luar mutex, dan Condvar agar stop bersamaan menunggu unregister selesai. Stop dipanggil sebelum taskbar/AppBar cleanup dari helper Quit/Restart, direct menu tray, console-control handler, dan updater `on_before_exit`; `RunEvent::Exit` tetap fallback.
- **Verifikasi:** QA independen PASS untuk semua jalur shutdown, race start/stop, dan kompatibilitas command/permission/event. Workspace check/Clippy/test (60 tes), `src-tauri cargo check/test --locked` (53 lulus, 1 ignored), rustfmt target dan `git diff --check` PASS. Kegagalan unregister dicatat; shutdown melanjutkan cleanup.
- **Batas:** Smoke listener WinRT nyata tetap membutuhkan izin Windows dan belum dijalankan. Pemindahan layanan domain ke `ethra-win32` dan adapter command menjadi D9b2–D9b3.
- **Status:** `DONE`; checkpoint `7c62bcc`.

### 2026-12-13 — Fase D9b2 — Layanan Notifications WinRT di ethra-win32 (`bloom-rust` + `bloom-qa`)
- **File:** `Cargo.toml`, `crates/ethra-win32/src/lib.rs`, `crates/ethra-win32/src/notifications.rs`.
- **Implementasi:** Menambahkan feature WinRT ke dependency workspace dan `WindowsNotificationService` yang menerima `Arc<dyn EventSink>`. Layanan menyediakan status/request permission (prompt dimulai host di UI thread), list toast newest-first, clear/remove/open, parsing payload core, typed added/removed event, serta listener dengan stop idempoten dan barrier untuk stop bersamaan.
- **Kompatibilitas:** Error per-record dilewati; AppUserModelID/ID fallback, app name fallback, timestamp FILETIME, judul/body, ID, status permission, validasi App ID dan perilaku best-effort sink dipertahankan. Tauri masih menjalankan implementasi lama sampai D9b3.
- **Verifikasi:** QA independen PASS. Workspace check/Clippy/test (66 tes), `src-tauri cargo check/test --locked` (54 lulus, 1 ignored), rustfmt target, dan `git diff --check` PASS. Tes baru tidak meminta izin WinRT.
- **Status:** `DONE`; checkpoint `60f1412`.

### 2026-12-13 — Fase D9b3 — Adapter Notifications Tauri (`bloom-rust` + `bloom-qa`)
- **File:** `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/src/notifications.rs`, `src-tauri/src/main.rs`.
- **Implementasi:** Mengganti listener/parser Tauri duplikat dengan adapter ke satu `WindowsNotificationService`, `EventSink` Tauri yang meneruskan nama/payload raw dan inisialisasi saat setup sebelum command window aktif. Wrapper mempertahankan semua command signature, status/error, no-arg status command, dan arg AppHandle command list. RequestAccessAsync tetap dimulai lewat `run_on_main_thread`; hanya status Allowed mengaktifkan listener.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (66), `src-tauri cargo check/test --locked` (51 lulus, 1 ignored), rustfmt adapter, dan `git diff --check` PASS. Seluruh jalur stop D9b1 tetap mendelegasikan ke service tunggal.
- **Status:** `DONE`; checkpoint `051bb79`.

### 2026-12-13 — Fase D10a — DTO Wi-Fi ke ethra-core (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/wifi.rs`, `crates/ethra-core/src/lib.rs`, `src-tauri/src/wifi.rs`.
- **Implementasi:** Menyatukan `WifiNetwork` dan `WifiNetworkList` sebagai DTO kanonis di core; Tauri mempertahankan path lama lewat re-export. Field, tipe, derives, dan bentuk serialisasi tidak berubah.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (67 tes), `src-tauri cargo check --locked`, rustfmt terarah, dan `git diff --check` PASS. Tes mencakup semua field dan `null` untuk `local_ip`/`vpn_name`.
- **Status:** `DONE`; checkpoint kode `b881a3f`.

### 2026-12-13 — Fase D10b — Layanan WLAN dan watcher (`bloom-rust` + `bloom-qa`)
- **File:** `Cargo.toml`, `crates/ethra-win32/src/lib.rs`, `crates/ethra-win32/src/wifi.rs`.
- **Implementasi:** Memindahkan scan/list, merge SSID mentah, profile, connect/disconnect/forget, SSID aktif, lookup IP/VPN dan callback WLAN ke Win32 service. Watcher menerima `Arc<dyn EventSink>`, mengirim `wifi-changed` dengan null payload, unregister serta menunggu callback aktif sebelum menutup client. Fitur Wi-Fi/IP Helper/NDIS/WinSock ditambahkan ke dependency workspace.
- **Remediasi QA:** QA awal menemukan koneksi antre dapat berjalan setelah watcher stop. Gate connect/stop kini diserialisasi: stop menunggu koneksi aktif sampai hasil/rollback selesai lalu mencegah koneksi baru; tes mengunci kedua urutan.
- **Verifikasi:** QA independen ulang PASS; workspace check/Clippy/test (79 tes: 24 Win32, 51 core, 4 app), rustfmt target, dan `git diff --check` PASS. Operasi WLAN nyata belum smoke-tested pada adapter Windows.
- **Status:** `DONE`; checkpoint `83038fb`.

### 2026-12-13 — Fase D10c1 — Watcher WLAN host-ownable (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/wifi.rs`.
- **Implementasi:** Mengganti penyimpanan `HANDLE` raw pointer menjadi integer token opaque privat yang hanya dikonversi kembali saat panggilan WLAN FFI; nilai tidak didereferensikan dan owner tetap berada di watcher. Compile-time test memastikan watcher dapat disimpan `Arc`-nya oleh host Tauri.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (80 tes), rustfmt target, dan `git diff --check` PASS.
- **Batas:** Konversi handle bergantung pada round-trip integer/pointer dengan lebar pointer yang sama; token tidak dipakai sebagai pointer memori Rust.
- **Status:** `DONE`; checkpoint `d0ac6ac`.

### 2026-12-13 — Fase D10c2 — Adapter Wi-Fi Tauri dan lifecycle shutdown (`bloom-rust` + `bloom-qa`)
- **File:** `src-tauri/src/wifi.rs`, `src-tauri/src/main.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/updater.rs`.
- **Implementasi:** Mengganti duplikasi WLAN dengan adapter ke satu `Arc<WifiNotificationWatcher>`; `EventSink` AppHandle meneruskan nama/payload raw. Enam command tetap sama, lima operasi async tetap memakai `spawn_blocking`, dan helper SSID/IP tetap melayani `get_wifi_status`.
- **Lifecycle:** Stop berjalan sebelum cleanup pada console-control, tray Quit/Restart, command Quit/Restart, updater `on_before_exit`, dan `RunEvent::Exit` fallback. Error dicatat dan cleanup diteruskan; startup tetap berjalan bila registrasi WLAN gagal.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (80 tes), Tauri check/Clippy/test (47 lulus, 1 ignored), dan `git diff --check` PASS. Ada Clippy warning lama di modul lain. Smoke koneksi, scan, dan unregister pada perangkat Wi-Fi Windows belum dilakukan.
- **Status:** `DONE`; checkpoint `ecb47cb`.

### 2026-12-13 — Fase D11a — Ekstraksi layanan radio bersama (`bloom-rust` + `bloom-qa`)
- **File:** `Cargo.toml`, `crates/ethra-win32/src/lib.rs`, `crates/ethra-win32/src/radio.rs`, `src-tauri/src/commands.rs`.
- **Implementasi:** Helper WinRT get/set radio dan COM MTA dipindah ke `ethra-win32::radio`; empat caller radio Wi-Fi/Bluetooth tetap di `spawn_blocking` dengan signature dan perilaku lama.
- **Verifikasi:** QA independen PASS; check/Clippy/test workspace (80) dan Tauri (47 lulus, 1 ignored), rustfmt terarah serta `git diff --check` lulus; 13 warning Clippy Tauri berasal dari kode lama lain.
- **Batas:** Smoke toggle radio pada perangkat Windows fisik belum dilakukan; layanan Bluetooth device/discovery/pairing dan teardown watcher berlanjut di D11b–D11d. **Checkpoint:** `a618302`.

### 2026-12-13 — Fase D11b1 — Prasyarat dependency Bluetooth (`bloom-rust` + `bloom-qa`)
- **File:** `Cargo.toml`, `crates/ethra-win32/Cargo.toml`, `Cargo.lock`, `src-tauri/Cargo.lock`.
- **Implementasi:** Mengaktifkan fitur Windows dan mengunci `windows-collections 0.3.2` agar layanan Bluetooth WinRT dapat dikompilasi di crate Win32; belum memindahkan logika Bluetooth.
- **Verifikasi:** QA independen PASS; workspace check/Clippy/test (80), Tauri check/Clippy/test (47 lulus, 1 ignored), dan diff-check PASS; 13 warning Tauri telah ada sebelumnya. **Checkpoint:** `66dd4ac`.

### 2026-12-13 — Fase D11b2 — Layanan Bluetooth native (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/lib.rs`, `crates/ethra-win32/src/bluetooth.rs`.
- **Implementasi:** `BluetoothService` dengan EventSink mengambil alih operasi WinRT device/audio, pairing dan watcher; `stop()` idempoten, menghentikan penerimaan operasi, membatalkan prompt pairing dan menunggu operasi/callback aktif.
- **Verifikasi:** QA independen PASS; workspace 87 tes (32 Win32), Tauri 47 lulus/1 ignored, check/Clippy/rustfmt/diff-check lulus. Tiga belas warning Clippy Tauri adalah warning lama; smoke perangkat fisik belum dilakukan. **Checkpoint:** `e717c9b`.

### 2026-12-13 — Fase D11c — Adapter Bluetooth Tauri (`bloom-rust` + `bloom-qa`)
- **File:** `src-tauri/src/bluetooth.rs`, `src-tauri/src/main.rs`.
- **Implementasi:** Singleton `Arc<BluetoothService>` menerima `AppHandle` melalui EventSink; enam command dan `spawn_blocking` tetap kompatibel, DTO `BtDevice` tetap tersedia pada path lama, dan setup mencatat kegagalan watcher tanpa menggagalkan startup.
- **Verifikasi:** QA independen PASS; enam declaration/registrasi/caller IPC diaudit; workspace 87 tes, Tauri 45 lulus/1 ignored, check/Clippy/rustfmt/diff-check lulus; 13 warning Tauri lama.
- **Batas:** Smoke list/connect/discovery/pairing dengan perangkat Bluetooth fisik belum dilakukan. Stop service di jalur shutdown host masih D11d. **Checkpoint:** `fb6eb02`.

### 2026-12-13 — Fase D11d — Lifecycle Bluetooth watcher pada shutdown (`bloom-rust` + `bloom-qa`)
- **File:** `src-tauri/src/bluetooth.rs`, `src-tauri/src/main.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/updater.rs`.
- **Implementasi:** Stop dijalankan sebelum cleanup pada console-control, tray dan command Quit/Restart, updater before-exit serta RunEvent Exit; no-op sebelum init/idempoten, error tercatat dan cleanup tidak dihentikan. Exit fallback turut melepas AppBar sebelum restore taskbar.
- **Verifikasi:** QA independen remediation PASS; workspace 87 tes, Tauri 45 lulus/1 ignored, check/Clippy/rustfmt/diff-check PASS; 13 warning Tauri sudah ada sebelumnya. Urutan Wi-Fi→Notifications tetap. **Checkpoint:** `5cd71c3`.
- **Batas:** Operasi Bluetooth nyata belum smoke-tested; seluruh jalur cleanup telah terhubung secara statis.

### 2026-12-15 — Klarifikasi observasi HWND Overlay (#009)

- `cargo run --locked -p ethra-overlay -- --perf-smoke` berakhir dengan exit code `0`. Probe proses Windows menemukan HWND berjudul `ETHRA Overlay`, `Responding=True`, dan window terlihat setelah setup native berjalan.
- Sampel pada detik 1 dan 2 menunjukkan `WS_EX_TOOLWINDOW`, `WS_EX_NOACTIVATE`, dan `WS_EX_TOPMOST` aktif. Jendela tetap tidak muncul pada `cua.listWindows()`; bukti ini mengoreksi interpretasi percobaan sebelumnya: CUA tidak menemukan HWND, tetapi OS memang membuatnya.
- Pada saat diagnosis 2026-12-15, ini belum membuktikan tampilan visual atau interaksi Overlay; smoke manual kemudian diselesaikan dan dicatat pada pembaruan 2026-12-17 di bagian akhir dokumen.

### 2026-12-15 — Perbaikan startup hybrid Tauri/Slint (#010)

- RCA: penutupan window Tauri `overlay` dengan `.close()` menjalankan `CloseRequested` handler yang memanggil jalur Quit; penghentian Bluetooth watcher lalu berlomba dengan startup async dan menghasilkan pesan `Bluetooth service is stopped`.
- Fix `src-tauri/src/main.rs` mengganti `.close()` dengan `.destroy()` saat hybrid sidecar mengganti WebView. QA check/Clippy/CodeGraph/diff-check PASS. Hybrid smoke sesudah fix mempertahankan Bloom dan sidecar tanpa pesan Bluetooth; Ctrl+C menghentikan keduanya dan memulihkan taskbar (visible, marker tidak ada).
- Smoke visual/interaksi, tray, AppBar pada seluruh exit path, dan domain native tetap pending; #003 belum ditutup.

## 4. Ringkasan File Final

- **Fase C:** `DONE`. EventSink, producer Alt+Tab/mouse, settings lock/path, hook shutdown, dan lifecycle WindowController siap sebagai fondasi migrasi fitur.
- **Fase D:** software gate `DONE` pada D17; penutupan lifecycle sidecar ditambahkan pada #005 D4 (`9876b97`). Manual Windows smoke lintas domain tetap pending dan tidak dihitung sebagai hasil software gate.
- **Fase E–F:** `DONE` pada #005; Settings Slint enam tab dan host bridge menggunakan data `SETTINGS.md` tanpa mengubah key, tipe nilai atau path kanonis. Tema memiliki parity mode light/dark/custom/adaptive.
- **Fase G:** `DONE` untuk software; Overlay Slint tetap sidecar di host Tauri, dengan lifecycle shutdown sidecar terhubung pada semua jalur yang diaudit.
- **Fase H:** QA software independen `PASS`; smoke Settings Slint terisolasi selesai pada #006. Smoke Overlay, lifecycle/taskbar-AppBar, tray, dan domain native dikonfirmasi PASS oleh user pada 2026-12-17; #003 selesai dan Notch #002 siap dimulai.
- **Risiko tersisa:** perbaikan settings bila file kanonis malformed masih manual; `PostThreadMessageW` yang gagal berulang dapat menghalangi unhook sebelum process exit; operasi HWND harus dilakukan pada thread/context DPI yang sesuai.

### 2026-12-17 — Plan #013 — Penutupan smoke manual #003

- User mengonfirmasi PASS untuk tiga kelompok checklist: (1) visual/interaksi Overlay, (2) Quit/Restart dan pemulihan taskbar/AppBar, (3) tray dan domain native termasuk Dock Extras, audio, brightness, thumbnail, Wi-Fi/Bluetooth, serta Shelf/OLE/WebView2/live HWND.
- Hasil dicatat sebagai konfirmasi manual user; tidak ada log instrumen atau pengukuran exact DWM present-rate. Pengukuran cadence tetap pekerjaan polish #004, bukan blocker prasyarat #003.
- **Status:** #003 / Fase H `COMPLETED`; prasyarat manual sebelum Notch #002 telah ditutup.
