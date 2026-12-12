# Rencana Implementasi Overlay (Prioritas Alt+Tab) — ETHRA (Slint + Hybrid)

> **Status:** Draft Perencanaan  
> **Nama Proyek Target:** **ETHRA** (sebelumnya Bloom / Bloomy Sunday)  
> **Fokus Saat Ini:** Membangun modul **Overlay** di Slint (Pure Rust) dengan prioritas pertama **Alt+Tab Switcher** berjalan stabil, menggunakan arsitektur **Hybrid Sidecar** bersama Tauri yang sudah ada.  
> **Dokumen Induk:** [slint-migration-plan.md](./slint-migration-plan.md)

---

## 1. Keputusan Arsitektur: Hybrid vs Kill Tauri/React

**Kesimpulan:** Aplikasi **bisa berjalan Hybrid** — **tidak perlu** mematikan seluruh React & Tauri untuk menjalankan Alt+Tab versi Slint.

### Kenapa Sidecar (Proses Terpisah) dan Bukan 1 Proses?
- Tauri (`tao`) dan Slint (`winit`) sama-sama membutuhkan **Win32 GUI main thread** untuk event loop-nya. Menjalankan keduanya dalam 1 proses di Windows berisiko deadlock COM/OLE dan konflik fokus window.
- **Solusi Hybrid Sidecar:**
  - `ethra-overlay.exe` (Slint Pure Rust) dijalankan sebagai **proses pendamping (child process)** atau mandiri saat dev.
  - Di sisi Tauri, saat mode hybrid aktif (misal via env `ETHRA_SLINT_OVERLAY=1` atau toggle setting), Tauri **menonaktifkan** `WH_KEYBOARD_LL` untuk Alt+Tab serta menyembunyikan/tidak membuat WebView `overlay`.
  - Dock, Notch, dan Settings tetap berjalan normal di Tauri+React tanpa gangguan, sementara RAM WebView2 untuk overlay langsung berkurang.
  - **Zero Throwaway Code:** Seluruh crate (`ethra-core`, `ethra-win32`, `ui/windows/overlay.slint`) nantinya langsung menjadi fondasi final saat migrasi penuh ke Pure Slint.

---

## 2. Strategi Rebranding ke **ETHRA**

Agar transisi mulus selama masa Hybrid tanpa merusak data/setting pengguna saat ini:
1. **Crate & UI baru langsung pakai nama ETHRA:**
   - Workspace crates: `crates/ethra-core`, `crates/ethra-win32`, `crates/ethra-overlay` (nantinya bergabung ke `ethra-app`).
   - Window class/title & splash branding: **ETHRA**.
2. **Kompatibilitas Settings Selama Hybrid:**
   - Selama Tauri Settings masih digunakan, `ethra-core` tetap membaca `%APPDATA%/bloom/settings.json` dan key `bloom-*` (dengan rencana auto-migrasi ke `%APPDATA%/ethra/settings.json` saat cutover penuh).
3. **Rebranding Penuh Repo/Installer:**
   - Dikerjakan terpisah saat cutover (atau kapan pun diminta) mencakup `package.json`, `tauri.conf.json`, `Cargo.toml`, tray icon/tooltip, dan installer.

---

## 3. Pembagian Fase Kerja (Kecil, Modular & Terverifikasi)

Setiap fase dirancang cukup kecil untuk 1 sesi kerja, memiliki **Verification Gate** yang jelas, dan diakhiri dengan **checkpoint `git commit`**.

### Fase O1 — Setup Workspace ETHRA & PoC Window Overlay Transparan
**Tujuan:** Membuktikan window Slint transparan, frameless, always-on-top, dan dynamic click-through bekerja mulus di Windows 11.
- **Tugas:**
  1. Buat Cargo workspace root (`Cargo.toml`) dengan 3 crate minimal: `crates/ethra-core`, `crates/ethra-win32`, `crates/ethra-overlay`.
  2. Pin versi `slint` + `slint-build` (`backend-winit`, `renderer-skia`, `raw-window-handle-06`) dan `windows = "0.62"`.
  3. Buat `ui/windows/overlay.slint` minimal (`no-frame: true; background: transparent; always-on-top: true;`).
  4. Di `crates/ethra-win32/src/window.rs`, terapkan Win32 extended styles pada `HWND` Slint: `WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE`, positioning full-monitor (DPI-aware), dan fungsi `set_click_through(hwnd, bool)` (`WS_EX_TRANSPARENT`).
- **Verification Gate:**
  - `cargo check --workspace` & `cargo clippy --workspace --all-targets` lolos.
  - `cargo run -p ethra-overlay` menampilkan panel uji di atas desktop transparan, tidak muncul di taskbar/Alt+Tab native, dan area kosong 100% click-through.

---

### Fase O2 — Ekstraksi Engine Alt+Tab Win32 ke `ethra-win32` (Pure Rust)
**Tujuan:** Memisahkan seluruh logika Win32 Alt+Tab dari Tauri menjadi modul Rust murni yang teruji.
- **Tugas:**
  1. Definisikan struct/enum domain di `crates/ethra-core/src/alttab.rs`: `AltTabWindowInfo`, `RgbaIcon`, `AltTabEvent` (`Open`, `Cycle`, `Confirm`, `Close`, `EdgeHover`), `AltTabConfig`.
  2. Pindahkan & rapikan logika dari `src-tauri/src/commands.rs` & `services.rs` ke `crates/ethra-win32/src/alttab.rs`:
     - Enumerasi window Z-order (`get_alttab_windows`, filter `ETHRA`/`Bloom`/`Program Manager`, hitung `count` per app).
     - Ekstraksi ikon aplikasi langsung ke RGBA (`Vec<u8>`, `u32`, `u32`) + in-memory cache (tanpa Base64).
     - Aksi window: `switch_to_window(hwnd)`, `close_window(hwnd)`, `launch_new_instance(path, name)`.
     - Dedicated thread `WH_KEYBOARD_LL` untuk menangkap `Alt+Tab`, `Alt+Shift+Tab`, `Alt+\`` (same-app), `Esc`, `Enter`, `ArrowUp/Down`, dan deteksi lepas tombol `Alt`.
- **Verification Gate:**
  - `cargo test --workspace` lolos (unit test filter/grouping/state machine Alt+Tab).
  - Zero dependensi `tauri` di `ethra-core` dan `ethra-win32`.

---

### Fase O3 — UI Alt+Tab MVP di Slint & Integrasi Core (Milestone Utama)
**Tujuan:** **Alt+Tab versi Slint berjalan fungsional dan bisa dipakai harian.**
- **Tugas:**
  1. Buat `ui/theme/tokens.slint` (palette dark/light, accent color Windows, radius, spacing).
  2. Buat `ui/panels/alttab.slint` mengikuti desain `AltTab.tsx`:
     - Drawer menempel sisi kanan/kiri layar dengan animasi buka/tutup halus.
     - Daftar window (`ListView` / `Flickable`) dengan ikon RGBA (`SharedPixelBuffer`), nama app, judul window, badge jumlah window, dan highlight item aktif.
  3. Buat `crates/ethra-overlay/src/bridge/alttab.rs`:
     - Terima `AltTabEvent` dari hook → `slint::invoke_from_event_loop(...)`.
     - Populate `VecModel<AltTabRow>` + konversi ikon ke `slint::Image`.
     - Handle quick-tap confirm (saat `Alt` dilepas cepat sebelum UI sempat render penuh).
     - Toggle `WS_EX_TRANSPARENT` otomatis (`false` saat Alt+Tab terbuka, `true` saat tertutup).
     - Klik item → `switch_to_window` + tutup.
- **Verification Gate:**
  - Tekan `Alt+Tab` memunculkan drawer Slint secara instan, tahan `Alt` + tekan `Tab` memindahkan highlight, lepas `Alt` langsung berpindah ke window target.
  - Quick tap `Alt+Tab` berpindah ke window sebelumnya tanpa nyangkut.
  - `Esc` membatalkan dan mengembalikan click-through 100%.

---

### Fase O4 — Paritas Fitur Penuh Alt+Tab (Search, Aero Peek, Context Menu, Edge Trigger, Settings Sync)
**Tujuan:** Menyamakan seluruh fitur lanjutan dari `src/components/AltTab.tsx`.
- **Tugas:**
  1. **Search & Pinned Mode:** Input pencarian live (`Search windows...` / `Search in <App>...`), auto-focus saat mode pinned (`confirm-on-release=false` atau dibuka dari edge), navigasi `ArrowUp`/`ArrowDown`/`Enter`.
  2. **Aero Peek:** Port `peek_window` & `unpeek_window` dengan debounce ~60ms saat hover/cycle item, dan pastikan selalu `unpeek` saat tutup/batal.
  3. **Context Menu:** Klik kanan pada item menampilkan menu (`Run another instance`, `Close window`) dengan clamp posisi di dalam drawer.
  4. **Edge Trigger (`WH_MOUSE_LL`):** Indicator bar tipis di tepi kiri/kanan layar + trigger buka drawer saat kursor menyentuh tepi layar.
  5. **Settings Watcher:** Baca `%APPDATA%/bloom/settings.json` secara live (`bloom-alttab-enabled`, `bloom-alttab-position`, `bloom-alttab-edge-trigger`, `bloom-alttab-confirm-on-release`, `bloom-alttab-shadow-*`, `bloom-overlay-display`, `bloom-scale`).
- **Verification Gate:**
  - Semua interaksi Alt+Tab (keyboard, mouse, search, peek, context menu, edge trigger) berfungsi tanpa stuck state.
  - Ubah posisi/shadow/edge-trigger di Settings langsung terefleksi di `ethra-overlay` tanpa restart.

---

### Fase O5 — Integrasi Hybrid dengan Tauri (Sidecar Mode)
**Tujuan:** Menjalankan `ethra-overlay.exe` (Slint) berdampingan dengan Dock, Notch, dan Settings (Tauri) tanpa konflik hook.
- **Tugas:**
  1. Di `src-tauri/src/services.rs` & `main.rs`, tambahkan deteksi mode hybrid (env `ETHRA_SLINT_OVERLAY=1` atau setting toggle):
     - Nonaktifkan hook Alt+Tab di sisi Tauri agar tidak berebut `WH_KEYBOARD_LL`.
     - Jangan tampilkan WebView `overlay` untuk Alt+Tab (atau sembunyikan seluruh WebView `overlay` setelah Fase O6–O7 selesai).
  2. Tambahkan manajemen lifecycle opsional di Tauri: spawn `ethra-overlay.exe` saat startup dan terminasi bersih saat Tauri Quit/Restart.
- **Verification Gate:**
  - Tauri (Dock + Notch + Settings) dan Slint (`ethra-overlay`) berjalan bersamaan di Windows 11 tanpa double-trigger `Alt+Tab` dan tanpa ghost process saat Quit.

---

### Fase O6 — Migrasi Volume & Brightness OSD + Per-App Volume Mixer
**Tujuan:** Memindahkan seluruh sisa HUD interaktif dari `Overlay.tsx` ke Slint.
- **Tugas:**
  1. Pindahkan WASAPI master volume, `get_audio_sessions`, `set_app_volume`, `set_app_mute`, WMI brightness, dan `hide_native_osd` ke `crates/ethra-win32/src/audio.rs` & `brightness.rs`.
  2. Bangun `ui/panels/controls_osd.slint` (slider vertikal volume & brightness, scroll wheel, drag, animasi persentase, auto-hide 2 detik).
  3. Bangun `ui/panels/volume_mixer.slint` (ekspansi kolom per-app + ikon RGBA + mute toggle + hit-test rect dinamis untuk mouse hook).
- **Verification Gate:**
  - Tombol hardware volume/brightness memunculkan OSD Slint dengan mulus, native Windows OSD tersembunyi.
  - Per-app volume mixer bisa di-drag & di-mute, area di luar panel tetap click-through.

---

### Fase O7 — Screen Corners & ETHRA Splash / Update Screen
**Tujuan:** Menyelesaikan 100% fitur window `overlay` sehingga WebView2 `overlay` di Tauri bisa dimatikan sepenuhnya.
- **Tugas:**
  1. Bangun layer 4 sudut layar (`ui/panels/screen_corners.slint`) yang menyesuaikan `cornerSize` dan posisi dock (`dockOnThisDisplay`), 100% click-through.
  2. Bangun `ui/panels/splash.slint` dengan branding **ETHRA** (startup splash & auto-update progress).
  3. Di Tauri hybrid mode, matikan penuh WebView `overlay` saat semua fitur O1–O7 sudah aktif di `ethra-overlay.exe`.
- **Verification Gate:**
  - Seluruh fungsi `Overlay.tsx` lama sudah tergantikan 100% oleh `ethra-overlay.exe`.
  - RAM idle turun signifikan (3 WebView2 aktif alih-alih 4).

---

## 4. Ringkasan Urutan Eksekusi

```mermaid
flowchart LR
    O1["Fase O1<br/>Workspace ETHRA &<br/>PoC Transparent Window"] --> O2["Fase O2<br/>Engine Alt+Tab<br/>Pure Rust (Win32)"]
    O2 --> O3["Fase O3<br/>UI Alt+Tab MVP Slint<br/>(Bisa Dipakai Harian)"]
    O3 --> O4["Fase O4<br/>Search, Peek, Menu,<br/>Edge Trigger & Settings"]
    O4 --> O5["Fase O5<br/>Integrasi Hybrid<br/>dengan Tauri"]
    O5 --> O6["Fase O6<br/>Volume/Brightness OSD<br/>& App Mixer"]
    O6 --> O7["Fase O7<br/>Screen Corners &<br/>ETHRA Splash"]
```
