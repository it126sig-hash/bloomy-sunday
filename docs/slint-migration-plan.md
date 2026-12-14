# Rencana Migrasi Bloom: React + Tauri v2 → Slint (Pure Rust)

> **Status:** Draft Perencanaan  
> **Target Aplikasi:** Bloom / Bloomy Sunday (`v0.5.5`, Windows-only Desktop Shell)  
> **Lisensi:** `GPL-3.0-only` (kompatibel 100% dengan lisensi GNU GPLv3 milik Slint)  
> **Mode Eksekusi:** Dirancang agar modular, terverifikasi, dan ramah untuk dikerjakan secara bertahap oleh AI Agent.

> **Status implementasi aktual (2026-12-14):** Workspace mencakup `ethra-core`, `ethra-win32`, `ethra-overlay`, dan PoC host `ethra-app`; aplikasi Tauri masih aktif dan meluncurkan Overlay Slint sebagai sidecar. Fase C prasyarat selesai. Fase D telah memindahkan DTO `MediaSessionItem`, Wi-Fi, `WindowsNotificationPayload`, `AudioSessionInfo`, `WifiStatus`, `ScreenRect` (re-export Tauri sebagai `IntRect`), `AppInfo`, `VirtualDesktopInfo`, logger, display-control state, updater policy, IO dokumen settings JSON generik, layanan WinRT Notifications, layanan WLAN, helper get/set radio WinRT bersama, dan `BluetoothService` native bebas Tauri dengan EventSink untuk device/audio, discovery, pairing dan watcher. Keenam command Bluetooth memakai adapter singleton Tauri; service dihentikan sebelum cleanup pada console-control, tray Quit/Restart, command Quit/Restart, updater before-exit dan RunEvent Exit fallback. Exit fallback melepas AppBar sebelum restore taskbar, sementara urutan stop Wi-Fi→Notifications dipertahankan. QA statis Bluetooth lulus; smoke perangkat fisik belum dilakukan. Tauri memakai adapter command singleton untuk notifications dan Wi-Fi; watcher keduanya dihentikan sebelum cleanup taskbar/AppBar pada jalur shutdown yang relevan. Permission prompt notification tetap dipanggil pada main thread. Monitor/work-area, DPI window, dan icon raw-RGBA berada di `ethra-win32`; WIC Base64 Tauri masih menjadi adapter legacy dan tercatat untuk D16. D14 memindahkan tray discovery/enumeration, host interaction, activation UIA dan native context-menu handling ke `ethra-win32::tray`; Tauri tetap menyediakan adapter state dan name resolver. Gate software D14 lulus dengan 50 tes Win32 dan check/Clippy/test workspace serta Tauri; smoke Windows pada medium-integrity untuk Explorer tray, grouping/order, promoted/overflow, activation/context menu dan cleanup masih pending. Sebagian besar backend domain, producer/handler event produksi, Settings Slint, dan integrasi penuh masih belum selesai. Adapter C3 tersedia untuk PoC, tetapi belum ada integrasi producer/handler fitur produksi. Lihat [code-inventory.md](./code-inventory.md) dan [work-log.md](./work-log.md) untuk status terkini. Nama package Slint memakai prefix `ethra-*`; key settings dan direktori data pengguna tetap memakai prefix/path `bloom-*`.

---

## 1. Ringkasan & Tujuan Migrasi

Bloom saat ini berjalan di atas **Tauri v2 + React 19 + 4 instance WebView2** (`main`/notch, `dock`, `overlay`, `settings`). Sebagian besar logika berat Windows (Win32 AppBar, keyboard/mouse hooks, WASAPI audio visualizer, SMTC media, WMI brightness, Wi-Fi/Bluetooth, tray scraper, thumbnail capture) **sudah ditulis dalam Rust murni** di `src-tauri/src/`.

Migrasi ke **Slint (`slint-ui/slint`)** bertujuan untuk:
1. **Menghapus ketergantungan WebView2 & runtime JS/React** (mengurangi konsumsi RAM idle dari ratusan MB menjadi puluhan MB dan mempercepat cold-start).
2. **Menghilangkan bottleneck IPC JSON + Base64** (ikon aplikasi, album art, dan live window thumbnail bisa langsung dikirim ke UI lewat `slint::SharedPixelBuffer<Rgba8Pixel>` di memori).
3. **Mempertahankan 100% kompatibilitas data pengguna** (`%APPDATA%/bloom/settings.json`, pinned apps, custom icons, dan keselamatan restore taskbar).
4. **Memaksimalkan kode Rust yang sudah ada** dengan memisahkan core Win32 dari `tauri::AppHandle` sehingga backend bisa dipakai ulang tanpa tulis ulang dari nol.

---

## 2. Inventaris & Pemetaan Arsitektur

### 2.1 Arsitektur Saat Ini vs Target

```mermaid
flowchart LR
    subgraph Old["Saat Ini (Tauri v2 + React)"]
        W1["4x WebView2<br/>(App, Dock, Overlay, Settings)"]
        IPC["Tauri IPC<br/>(135+ commands & 31 events<br/>JSON + Base64)"]
        BE1["src-tauri/src/*<br/>(Win32 + tauri::AppHandle)"]
        W1 <--> IPC <--> BE1
    end

    subgraph New["Target (Pure Rust + Slint)"]
        UI["4x Slint Window (.slint)<br/>(Notch, Dock, Overlay, Settings)"]
        BR["UI Bridge & EventBus<br/>(invoke_from_event_loop +<br/>SharedPixelBuffer + Models)"]
        BE2["ethra-core + ethra-win32<br/>(Pure Rust, bebas Tauri)"]
        UI <--> BR <--> BE2
    end
```

### 2.2 Pemetaan 4 Window UI

| Window Saat Ini | File React Utama | Ukuran Kompleksitas | Target Komponen Slint | Prioritas Migrasi |
| :--- | :--- | :--- | :--- | :--- |
| **`settings`** | `Settings.tsx`, `settings/*` (6 tab) | Rendah–Sedang | `ui/windows/settings.slint` | **#1 (Paling mudah & aman)** |
| **`overlay`** | `Overlay.tsx`, `AltTab.tsx`, `EdgeSurface.tsx` | Sedang | `ui/windows/overlay.slint` | **#2 (Validasi transparan + thumbnail)** |
| **`main` (Notch / Top Panel)** | `App.tsx`, `CaelestiaTopPanel.tsx`, `NotchCalendar.tsx`, `useWeather.ts` | Tinggi | `ui/windows/notch.slint` | **#3 (Media, FFT, Shelf, Calendar)** |
| **`dock`** | `Dock.tsx` (~128 KB), `WifiPanel`, `BluetoothPanel`, `ControlCenterPopover`, `PowerPresetsPopover`, `DockSystrayView` | Sangat Tinggi | `ui/windows/dock.slint` | **#4 (Paling kompleks, terakhir)** |

### 2.3 Pemetaan Dependensi Tauri → Crate Rust Pengganti

| Dependensi Tauri Saat Ini | Fungsi di Bloom | Pengganti Pure Rust | Catatan Implementasi |
| :--- | :--- | :--- | :--- |
| `tauri` (windowing + runtime) | Multi-window, lifecycle, event loop | `slint` (`backend-winit`, `renderer-skia` atau `renderer-femtovg`, `raw-window-handle-06`) | Slint memegang main thread; Tokio runtime jalan di background thread. |
| `tauri` (`tray-icon` feature) | System tray icon & menu (`Open Settings`, `Restart`, `Quit`) | `tray-icon` + `muda` | Crate yang sama persis dengan yang dipakai Tauri di balik layar. |
| `tauri-plugin-opener` | Buka URL / file / folder | `open` crate atau `ShellExecuteW` (`windows`) | `windows` sudah dipakai di proyek. |
| `tauri-plugin-dialog` | Import/export settings, pilih custom icon | `rfd` (`rfd::FileDialog` / `AsyncFileDialog`) | Native Windows file picker tanpa WebView. |
| `tauri-plugin-clipboard-manager` | Copy teks dari panel/notifikasi | `arboard` | Ringan, native Windows clipboard. |
| `tauri-plugin-autostart` | Jalankan saat startup Windows | Win32 Registry (`HKCU\...\Run`) | Sudah sebagian diimplementasikan di `commands.rs` (`is_autostart_enabled`, `set_autostart`). |
| `tauri-plugin-drag` | Drag file **keluar** dari Shelf ke aplikasi lain | Win32 OLE `DoDragDrop` (`IDataObject` + `IDropSource`) | Fitur `Win32_System_Ole` sudah aktif di `Cargo.toml`. |
| `tauri-plugin-updater` | Cek & instal update otomatis | `reqwest` + `semver` + verifikasi signature + jalankan installer NSIS | Pertahankan format manifest/release check yang ada di `updater.rs`. |
| `window-vibrancy` | Efek Mica di window `settings` | `window-vibrancy` (langsung lewat `raw-window-handle`) atau `DwmSetWindowAttribute` | Tetap bisa dipakai langsung ke `HWND` Slint. |
| Browser `fetch()` (`useWeather.ts`, `useAnnouncement.ts`) | Fetch cuaca (Open-Meteo, ipapi) & pengumuman | `reqwest` (`rustls-tls`) di Tokio worker | Menghilangkan kebutuhan CSP & CORS. |
| `framer-motion` + `@dnd-kit` | Animasi morph/spring, reorder icon dock | Slint `animate` + state machine pointer `TouchArea` | Perlu komponen reusable `.slint` khusus. |
| `lucide-react` + `src/icons/sf/*.svg` | Ikon UI | Asset `.svg` lokal dirender lewat `@image-url("...")` di Slint | Ekspor hanya ikon Lucide yang benar-benar dipakai ke `ui/assets/icons/`. |

### 2.4 Audit Coupling Tauri di Backend Rust (`src-tauri/src/`)

Berdasarkan analisis kode saat ini, modul backend memiliki tingkat ketergantungan Tauri yang berbeda:

- **Coupling Sangat Rendah (siap langsung dipindah ke `ethra-core`/`ethra-win32`):**
  `types.rs`, `diagnostics.rs`, `shelf_preview.rs`, `tray.rs`, `state.rs` (1 ref), `shelf.rs` (1 ref).
- **Coupling Sedang (hanya butuh pengganti `app.emit(...)` & path resolver `%APPDATA%`):**
  `utils.rs` (6 ref), `updater.rs` (5 ref), `dock_extras.rs` (7 ref), `notifications.rs` (8 ref), `wifi.rs` (12 ref), `bluetooth.rs` (12 ref).
- **Coupling Tinggi (butuh abstraksi `WindowRegistry` + `EventSink`):**
  `services.rs` (32 ref), `main.rs` (25 ref), `commands.rs` (180 ref — mayoritas hanya anotasi `#[tauri::command]` + akses `app.get_webview_window(...)` + `app.emit(...)`).

**Kesimpulan:** ~85% logika Win32 di backend dapat dipakai ulang setelah mengganti `tauri::AppHandle` dengan trait/struct abstraksi internal (`ShellRuntime` / `EventSink`).

---

## 3. Tantangan Teknis & Keputusan Arsitektur (Wajib Spike di Fase 0)

Sebelum migrasi penuh, ada **5 risiko teknis spesifik Slint di Windows** yang harus dibuktikan dengan prototipe kecil (PoC):

### 3.1 Transparent + Frameless + Dynamic Click-Through (`HWND`)
- **Kebutuhan Bloom:** `main`, `dock`, dan `overlay` adalah window transparan tanpa bingkai, tidak muncul di taskbar/Alt-Tab (`WS_EX_TOOLWINDOW`), `always-on-top`, dan secara dinamis mengaktifkan/menonaktifkan click-through (`WS_EX_TRANSPARENT`) tergantung posisi kursor dari `WH_MOUSE_LL`.
- **Strategi Slint:**
  - Properti `.slint`: `no-frame: true; background: transparent; always-on-top: true;`
  - Ekstrak `HWND` via `slint::Window::window_handle()` (`raw-window-handle-06`) tepat setelah `.show()`.
  - Terapkan `WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE` dan toggle `WS_EX_TRANSPARENT` menggunakan `SetWindowLongPtrW` sama seperti `set_ignore_cursor_events` sekarang.
- **Yang harus diuji di PoC:** Pastikan kombinasi renderer Slint (`skia` vs `femtovg`) + `background: transparent` + `WS_EX_LAYERED`/`WS_EX_TRANSPARENT` tidak menimbulkan layar hitam, flicker, atau gagal terima klik di Windows 11.

### 3.2 Pengganti CSS `backdrop-filter: blur(...)`
- **Masalah:** Slint **tidak** memiliki efek CSS `backdrop-filter: blur()` per-elemen terhadap konten desktop di belakang window.
- **Keputusan Desain:**
  1. **Window `settings`:** Gunakan **Windows Mica** native via `DwmSetWindowAttribute` (`DWMWA_SYSTEMBACKDROP_TYPE`) — hasil identik dengan sekarang.
  2. **Window `notch`, `dock`, `overlay`:** Ada dua opsi yang harus dipilih setelah PoC:
     - **Opsi A (Direkomendasikan untuk MVP & performa):** Permukaan semi-transparan dengan gradasi halus + border highlight + drop shadow (tanpa live desktop blur per-elemen), **atau** pisahkan ukuran window seketat mungkin dengan bounding box UI sehingga bisa memakai DWM Acrylic + rounded corners native Windows 11.
     - **Opsi B:** Capture latar belakang / DWM blur region (lebih kompleks, risiko performa tinggi saat window di belakang bergerak).
  - *Catatan:* Pilih **Opsi A** dulu agar migrasi cepat selesai; efek blur native bisa ditingkatkan terpisah setelah paritas fitur tercapai.

### 3.3 Rendering Gambar, Ikon, Thumbnail & Audio Visualizer
- **Ikon & Thumbnail:** Ubah fungsi Rust yang sekarang mengembalikan `data:image/png;base64,...` agar mengembalikan struct `RgbaImageData { width, height, rgba: Vec<u8> }`. Di UI thread, konversi langsung menjadi `slint::Image::from_rgba8(SharedPixelBuffer::clone_from_slice(...))`.
- **Audio Visualizer (FFT):** Jangan kirim array besar lewat JSON setiap 16ms. Gunakan `ModelRc<f32>` (berisi 8–24 bar level) yang di-update via `VecModel::set_row_data` pada ~30–60 FPS hanya saat media aktif & notch terbuka.

### 3.4 Shelf Drag-and-Drop (Inbound & Outbound)
- **Drag-In (dari Explorer ke Shelf):** Pasang Win32 `DragAcceptFiles` (`WM_DROPFILES`) atau COM `RegisterDragDrop` pada `HWND` window `notch` (atau subclass `WndProc` di `ethra-win32`).
- **Drag-Out (dari Shelf ke aplikasi lain):** Implementasikan helper Win32 OLE `DoDragDrop` dengan `CF_HDROP` `IDataObject` di `ethra-win32/src/drag_drop.rs` untuk menggantikan `tauri-plugin-drag`.

### 3.5 Threading Model: Slint Event Loop + Tokio + Win32 Hooks
- Slint **wajib** menjalankan `slint::run_event_loop()` di main thread.
- Buat satu `tokio::runtime::Runtime` (multi-threaded) untuk tugas async (weather, updater, WinRT media/Wi-Fi/Bluetooth/notifications).
- Win32 low-level hooks (`WH_MOUSE_LL`, `WH_KEYBOARD_LL`, `SetWinEventHook`) tetap berjalan di dedicated OS thread masing-masing dengan Win32 message pump.
- Semua komunikasi dari worker/hook ke UI melewati satu channel `EventBus` → `slint::invoke_from_event_loop(...)` agar aman (thread-safe) dan tidak pernah deadlock.

---

## 4. Struktur Direktori Target (Cargo Workspace)

Agar migrasi bisa berjalan **berdampingan** dengan Tauri tanpa merusak aplikasi yang sedang jalan (strategi *strangler fig* / side-by-side branch), gunakan struktur Cargo Workspace baru:

```text
bloom/
├── Cargo.toml                  # Workspace root
├── docs/
│   └── slint-migration-plan.md # Dokumen ini
├── crates/
│   ├── ethra-core/             # Pure Rust: state, settings.json, types, theme tokens,
│   │                           # weather, announcement, updater, indonesia_holidays, EventBus
│   ├── ethra-win32/            # Pure Win32/WinRT: AppBar, taskbar hide/restore + watchdog,
│   │                           # mouse/keyboard/winevent hooks, audio/FFT, SMTC media,
│   │                           # brightness, wifi, bluetooth, tray scraper, thumbnails,
│   │                           # dock_extras, shelf, OLE drag-drop, notifications
│   └── ethra-app/              # Binary utama Slint (pengganti src-tauri + src/)
│       ├── build.rs            # slint_build::compile(...)
│       ├── Cargo.toml
│       └── src/
│           ├── main.rs         # Single-instance, crash recovery, tray, Slint event loop
│           ├── windows.rs      # Manajemen HWND, AppBar binding, positioning, click-through
│           ├── bridge/         # Adapter Rust <-> Slint per window
│           │   ├── mod.rs
│           │   ├── settings.rs
│           │   ├── overlay.rs
│           │   ├── notch.rs
│           │   └── dock.rs
│           └── models.rs       # Konversi struct Rust <-> Slint VecModel & SharedPixelBuffer
├── ui/                         # Semua file .slint & asset UI
│   ├── theme/
│   │   ├── tokens.slint        # Global palette, spacing, radius, typography, accent color
│   │   └── animations.slint    # Konstanta durasi & easing
│   ├── components/             # Komponen reusable (Button, Switch, Slider, Popover, Tooltip, Card)
│   ├── panels/                 # WifiPanel, BluetoothPanel, ControlCenter, PowerPresets, Calendar, Shelf, AltTab
│   ├── windows/
│   │   ├── settings.slint
│   │   ├── overlay.slint
│   │   ├── notch.slint
│   │   └── dock.slint
│   └── assets/
│       ├── fonts/              # syne-800.ttf / woff2 -> konversi ke .ttf untuk Slint
│       └── icons/              # SVG SF Symbols + Lucide icons yang dipakai
└── legacy-tauri/ (opsional atau tetap di branch terpisah sampai Fase 7 selesai)
```

> **Catatan Font:** Slint mendukung `.ttf` dan `.otf`. Font `src/assets/fonts/syne-800.woff2` perlu dikonversi ke `.ttf` sebelum di-import lewat `import "./assets/fonts/Syne-ExtraBold.ttf";`.

---

## 5. Roadmap Migrasi Bertahap

Setiap fase didesain agar bisa diselesaikan dalam 1–3 sesi pengembangan, memiliki **verification gate** yang objektif, dan diakhiri dengan **checkpoint `git commit`**.

### Fase 0: Technical Spike & PoC Windows (Wajib Pertama)
**Tujuan:** Membuktikan tidak ada *blocker* fatal pada Slint di Windows 11 sebelum memindahkan puluhan ribu baris kode.

- **Tugas:**
  1. Pertahankan workspace `ethra-core`, `ethra-win32`, dan `ethra-overlay`; tambahkan host Slint `crates/ethra-app` berdampingan dengan aplikasi Tauri. Versi Slint saat ini dipin ke `=1.19.1`, Winit diaktifkan oleh crate overlay, dan runtime overlay saat ini memilih software renderer.
  2. Buat PoC 2 window bersamaan:
     - Window 1: Frameless, transparent, `always-on-top`, `WS_EX_TOOLWINDOW`, toggle `WS_EX_TRANSPARENT` via hotkey/timer.
     - Window 2: Frameless + Mica (`window-vibrancy` / `DwmSetWindowAttribute`) + `WindowMoveArea` untuk drag.
  3. Uji `tray-icon` + `muda` berjalan bersama `slint::run_event_loop()`.
  4. Uji render `SharedPixelBuffer` (gambar RGBA in-memory) & font custom `.ttf`.
  5. Uji renderer yang tersedia pada kombinasi window transparan, resize, dan click-through. Jangan mengasumsikan Skia/Femtovg: software renderer adalah baseline saat ini karena kode Overlay menyebut alpha Femtovg hilang setelah resize. Catat hasil renderer dan strategi backdrop di log keputusan.
- **Verification Gate:**
  - `cargo check --locked` & `cargo clippy --all-targets` lolos tanpa error.
  - PoC jalan di Windows 11 dalam satu proses Slint: dua window tampil bersama; window transparan tidak hitam/flicker, tidak muncul di taskbar/Alt-Tab, klik tembus saat click-through ON dan tertangkap saat OFF, Mica tampil di window 2, tray menu merespons, dan RGBA in-memory tampil benar.

---

### Fase 1: Decoupling Backend Rust (`ethra-core` & `ethra-win32`)
**Tujuan:** Memisahkan seluruh logika bisnis & Win32 dari `tauri::AppHandle` sehingga 100% independen dari Tauri.

- **Tugas:**
  1. Definisikan `enum ShellEvent` di `ethra-core` untuk menggantikan 31 string event `app.emit(...)` (`MediaUpdate`, `WindowsChanged`, `BrightnessChange`, `DockOverlap`, `NotchOverlap`, `AltTabCycle`, `WifiChanged`, `BluetoothChanged`, `ShelfDragDrop`, `SettingsChanged`, dll.).
  2. Definisikan trait `WindowController` (get/set rect, show/hide, set click-through, get `HWND`, get monitor scale factor) dan `EventSink` (`fn emit(&self, event: ShellEvent)`).
  3. Pindahkan modul bebas/minim Tauri ke `ethra-core`: `types`, `state`, `settings` (dari `utils.rs`, tetap baca/tulis `%APPDATA%/bloom/settings.json` sesuai `SETTINGS.md`), `diagnostics`, `updater`, plus port logika `useWeather.ts`, `useAnnouncement.ts`, dan `indonesiaHolidays.ts` ke Rust.
  4. Pindahkan modul Win32 ke `ethra-win32`: `services.rs` (hooks, AppBar, taskbar hide/restore, watchdog, audio visualizer, thumbnail capture), `tray.rs`, `wifi.rs`, `bluetooth.rs`, `dock_extras.rs`, `shelf.rs`, `shelf_preview.rs`, `notifications.rs`, dan fungsi non-Tauri dari `commands.rs`.
  5. Ubah fungsi ikon & thumbnail agar menyediakan raw RGBA (`Vec<u8>`, `u32`, `u32`) alih-alih wajib encode Base64.
  6. Pertahankan seluruh safety mechanism taskbar (`--taskbar-watchdog`, marker file crash-recovery, `SetConsoleCtrlHandler`, single-instance mutex/event).
- **Verification Gate:**
  - `cargo test --workspace` lolos (termasuk unit test existing dari `src-tauri` yang dipindahkan ke `ethra-core`/`ethra-win32`).
  - Zero referensi `tauri::` di dalam `crates/ethra-core` dan `crates/ethra-win32`.

---

### Fase 2: Design System Slint & Window #1 (`Settings`)
**Tujuan:** Membangun fondasi UI Slint (tema, komponen dasar, sinkronisasi settings) dan memigrasikan window termudah (`Settings`) hingga tuntas.

- **Tugas:**
  1. Buat `ui/theme/tokens.slint` (Global `Theme`: dark/light mode, Windows system accent color, surface/text/border colors, typography scale, `scale` factor) yang mencerminkan `src/theme.ts`.
  2. Buat pustaka komponen dasar di `ui/components/`: `BloomSwitch`, `BloomSlider`, `BloomSelect`, `BloomButton`, `SettingRow`, `SectionCard`, `TabSidebar`.
  3. Konversi ikon SVG yang dibutuhkan ke `ui/assets/icons/` dan font `Syne` ke `.ttf`.
  4. Bangun `ui/windows/settings.slint` beserta 6 tab (`General`, `Appearance`, `Notch`, `Dock`, `Overlays`, `About`) + banner announcement.
  5. Implementasikan `crates/ethra-app/src/bridge/settings.rs`: baca/tulis settings.json, file dialog import/export via `rfd`, toggle autostart, cek/instal update, Mica backdrop, resize sesuai `scale`, dan system tray (`Open Settings`, `Restart`, `Quit`).
- **Verification Gate:**
  - Semua 6 tab Settings tampil rapi, responsif terhadap perubahan tema & `scale`.
  - Mengubah setting tersimpan ke `%APPDATA%/bloom/settings.json` dan perubahan eksternal pada file terdeteksi otomatis.
  - Import/export/reset settings bekerja; tombol close menyembunyikan window tanpa exit proses; tray `Quit` keluar bersih.

---

### Fase 3: Window #2 (`Overlay`: OSD, Volume Mixer, Alt+Tab, Splash)
**Tujuan:** Memvalidasi window transparan always-on-top dengan interaksi mouse hook, click-through dinamis, dan live thumbnail RGBA.

- **Tugas:**
  1. Bangun `ui/windows/overlay.slint` mencakup:
     - **Volume OSD** & **Brightness OSD** (slider interaktif + auto-hide timer + animasi masuk/keluar).
     - **Per-App Volume Mixer** (daftar `AudioSession` + ikon aplikasi `SharedPixelBuffer` + mute toggle + pelaporan `volume_mixer_rect` ke `ethra-win32` agar click-through mati saat kursor di area mixer).
     - **Alt+Tab Switcher** (`ui/panels/alttab.slint`): grid window aktif, live DWM thumbnail (`SharedPixelBuffer`), siklus keyboard (`AltTabCycle`, `AltTabConfirm`, `AltTabClose`), tutup window langsung dari switcher.
     - **Splash screen** (opsional saat startup).
  2. Hubungkan `WH_KEYBOARD_LL` & `WH_MOUSE_LL` dari `ethra-win32` ke `bridge/overlay.rs`.
- **Verification Gate:**
  - Tombol hardware volume/brightness memunculkan OSD halus, native Windows OSD tetap tersembunyi.
  - `Alt+Tab` menampilkan thumbnail live dengan cepat tanpa lag, pindah fokus window akurat, tidak pernah nyangkut saat `Alt` dilepas.
  - Area kosong di luar OSD/Mixer 100% click-through ke desktop/aplikasi di bawahnya.

---

### Fase 4: Window #3 (`Main`: Notch / Dynamic Island & Caelestia Top Panel)
**Tujuan:** Memigrasikan Notch/Top Bar beserta fitur media, cuaca, kalender, notifikasi, dan Shelf.

- **Tugas:**
  1. Pecah UI menjadi sub-panel modular di `ui/panels/`:
     - `NotchHeader` / `TriggerIndicator` (pill/bar collapsed state, hover/click expand, smart overlap auto-hide).
     - `MediaWidget` (SMTC controls: play/pause/prev/next/seek, source selector, album art RGBA, audio visualizer FFT 30–60fps).
     - `CalendarPanel` (`NotchCalendar` + tanggal merah dari modul `indonesia_holidays` di `ethra-core`).
     - `WeatherWidget` (data dari Tokio weather worker).
     - `NotificationPanel` (Windows Toast history, unread badge, clear/remove/open app).
     - `ShelfPanel` (daftar max 10 file, preview thumbnail dari `shelf_preview`, copy/open/prune).
     - `SystemMetrics` (CPU, RAM, Disk, Network speed).
  2. Implementasikan **Shelf Drag-In** (Win32 drop target di `HWND` notch) dan **Shelf Drag-Out** (Win32 OLE `DoDragDrop`).
  3. Hubungkan AppBar mode (`notch` top bar mode vs floating/peek/smart) & multi-monitor positioning.
- **Verification Gate:**
  - Semua tab Caelestia/Notch berfungsi, mengingat tab terakhir sesuai setting.
  - Media visualizer bergerak mulus saat audio diputar dan berhenti (0% CPU UI) saat audio pause/notch tertutup.
  - Drag file dari Explorer masuk ke Shelf, dan drag file dari Shelf keluar ke Explorer/browser berhasil.
  - Mode AppBar memesan ruang kerja monitor dengan benar dan melepaskannya saat mode diubah atau aplikasi keluar.

---

### Fase 5: Window #4 (`Dock` & Quick Panels)
**Tujuan:** Memigrasikan window terbesar (`Dock.tsx`) secara bertahap per sub-fitur agar tidak menjadi satu diff raksasa.

Pecah Fase 5 menjadi 4 sub-fase kecil:
- **Fase 5A — Core Dock Strip & App Management:**
  - Pinned apps + running windows (pertahankan logika `appIdentity` & browser host PWA/profile grouping dari `Dock.tsx`).
  - Indikator active/focused/running dot, klik fokus/minimize/launch new instance, context menu (pin/unpin, close, force close, custom icon), `Win+1..9` shortcut.
  - AppBar bottom/left/right + hide native Windows taskbar + smart/auto-hide + overlap detection.
- **Fase 5B — Hover Morph, Window Preview & Drag-to-Reorder:**
  - Animasi hover scale/morph ikon dock (`animate` Slint).
  - Hover preview popover untuk multi-window satu aplikasi + `peek_window`/`unpeek_window`.
  - Drag-to-reorder pinned apps langsung di dock (state machine `TouchArea` + simpan urutan ke `pinned_apps`).
- **Fase 5C — Dock Extras & Systray Mirror:**
  - Folder/drives/recycle bin (`dock_extras`) + eject drive + custom folder.
  - `DockSystrayView` (ikon system tray Windows + left click activate + right click native context menu).
- **Fase 5D — Quick Panels & Status Popovers:**
  - `WifiPanel` (list SSID, scan, connect/disconnect/forget, toggle).
  - `BluetoothPanel` (list device, discovery, pair/unpair/connect, toggle).
  - `ControlCenterPopover` (quick toggles, volume/brightness sliders, virtual desktop switcher, system power actions: sleep/restart/shutdown).
  - `PowerPresetsPopover` (power plan switcher).
- **Verification Gate:**
  - Native Windows taskbar tersembunyi saat dock aktif dan **pasti kembali normal** saat Quit, Restart, maupun force-kill (uji crash recovery watchdog).
  - Reorder pinned app tersimpan setelah restart.
  - Semua popover (Wi-Fi, Bluetooth, Control Center, Power Presets, Window Preview) membuka di posisi akurat lintas DPI/multi-monitor dan tertutup saat klik di luar (`dock-outside-click`).

---

### Fase 6: Polish, Performa, Packaging & Release Pipeline
**Tujuan:** Menyamakan kualitas visual, stabilitas jangka panjang, dan otomasi build/installer.

- **Tugas:**
  1. **Benchmark & Profiling Memori/CPU:** Bandingkan RAM idle, CPU idle, dan startup time vs versi Tauri v0.5.5. Pastikan tidak ada memory leak pada `SharedPixelBuffer` cache / thumbnail.
  2. **Multi-monitor & DPI Scaling Stress Test:** Uji pindah monitor, ubah scale factor 100%→150%, sleep/wake Windows (reconcile AppBar & posisi 4 window).
  3. **Packaging & Installer:** Ganti bundling Tauri dengan `cargo-packager` atau skrip NSIS langsung (`makensis`) yang menghasilkan installer Windows (`.exe`) dengan ikon, single-binary Rust, dan dukungan updater manifest.
  4. **Update CI & Scripts:** Perbarui `.github/workflows/` (hapus step Bun/Node/Vite untuk app utama; cukup Rust toolchain + `cargo clippy` + `cargo test` + build release), perbarui `scripts/bump-version.mjs` dan `RELEASE_CHECKLIST.md`.
- **Verification Gate:**
  - Cold-start < 1 detik, idle CPU < 1%, idle RAM jauh di bawah versi WebView2.
  - Uji instalasi bersih di mesin Windows tanpa WebView2 runtime khusus.
  - Uji crash-kill (`taskkill /F`) → native taskbar pulih otomatis oleh watchdog.

---

### Fase 7: Cutover & Cleanup Legacy Tauri/React
**Tujuan:** Menghapus kode legacy setelah versi Slint stabil di produksi (N-1 release terverifikasi).

- **Tugas:**
  1. Hapus `src/`, `src-tauri/`, `index.html`, `dock.html`, `overlay.html`, `settings.html`, `vite.config.ts`, `tsconfig.json`, `package.json` root (kecuali `website/` yang terpisah).
  2. Perbarui `AGENTS.md`, `README.md`, dan `SETTINGS.md` untuk mencerminkan arsitektur Slint.

---

## 6. Panduan Eksekusi Khusus untuk AI Agent

Karena migrasi ini akan dikerjakan dengan bantuan AI Agent, terapkan aturan berikut agar AI tidak tersesat, tidak halusinasi API, dan tidak membuat diff besar yang sulit di-debug:

1. **Jangan Pernah Migrasi Semua Sekaligus**
   - Jalankan **1 fase (atau 1 sub-fase di Fase 5) per sesi**. Setiap sesi harus berhenti pada state yang bisa dikompilasi (`cargo check --workspace`, `cargo clippy --workspace --all-targets`, `cargo test --workspace`).
2. **Pisahkan `.slint` (Tampilan) dari `bridge/*.rs` (Logika)**
   - File `.slint` hanya boleh berisi layout, state visual, properti input, dan `callback`. Jangan menaruh logika bisnis di dalam `.slint`.
   - Jaga ukuran tiap file `.slint` tetap kecil (< 300–400 baris) dengan memecah panel ke `ui/panels/*.slint`. File kecil membuat konteks AI jauh lebih akurat.
3. **Kunci Versi Slint & Referensi Sintaks**
   - Pin versi crate `slint` dan `slint-build` (misal `slint = "=1.x.y"`) di `Cargo.toml` workspace agar AI selalu mengacu pada satu versi API yang konsisten.
   - Berikan contoh 1 file komponen `.slint` + 1 file `bridge/*.rs` yang sudah berjalan (dari Fase 0/2) sebagai pola kanonis yang wajib diikuti AI di fase-fase berikutnya.
4. **Satu Source of Truth untuk Settings & Events**
   - Pertahankan nama key `bloom-*` persis seperti di `SETTINGS.md` agar tidak ada migrasi data pengguna yang berisiko merusak config lama.
   - Semua event dari `ethra-win32` ke UI harus lewat enum `ShellEvent` yang strongly-typed (bukan string literal rawan typo).
5. **Aturan Keselamatan Taskbar (Non-Negotiable)**
   - Setiap kali AI menambah jalur exit, restart, panic handler, atau window close, wajib memanggil `restore_taskbar_and_release_appbars()`.
   - Saat development oleh AI Agent, sediakan flag environment `BLOOM_DEV_KEEP_TASKBAR=1` agar selama uji coba UI Slint, taskbar Windows developer tidak hilang jika build sedang eksperimental.
6. **Checklist Prompt untuk Memulai Setiap Fase**
   Saat menugaskan AI Agent di sesi baru, cukup rujuk dokumen ini:
   > *"Baca `docs/slint-migration-plan.md`, kerjakan **Fase X** saja. Pastikan `cargo check`, `cargo clippy`, dan `cargo test` lolos serta penuhi seluruh Verification Gate sebelum commit."*
