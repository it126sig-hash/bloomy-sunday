# Settings

## Ringkasan & Batas Modul

Settings mengedit preferensi Bloom yang tersimpan pada `%APPDATA%/bloom/settings.json`. Tauri/React `settings` tetap menjadi jalur produksi. Host Slint `ethra-app --settings` membuka window Settings mandiri untuk migrasi side-by-side; implementasi ini belum memindahkan empat window Tauri dan tidak memutus kontrak legacy.

## Kontrak Publik

### Tauri IPC Commands

- `open_settings_window` menampilkan atau memfokuskan window Settings Tauri; dipakai host/tray dan launcher Bloom.
- `close_settings_window` menyembunyikan window Settings Tauri; dipanggil `src/Settings.tsx`.
- `resize_settings_window` mengubah ukuran window Tauri sesuai scale yang aktif; dipanggil `src/Settings.tsx`.
- `save_setting` melakukan update satu key dengan lock proses dan lock file, lalu mengirim `settings-changed`.
- `reset_settings` menghapus preferensi `bloom-*` kecuali marker lifecycle dan menyiarkan perubahan eksternal.
- Slint Settings mengimpor/mengekspor langsung melalui host Rust dengan dialog native, validasi JSON dan batas impor 1 MiB. Perubahan ini tidak menambah command Tauri; command Settings legacy tetap dipertahankan.

### Tauri Events

- `settings-changed` — emit setelah penyimpanan Tauri, payload `{key, value}`; diterima hook sync frontend.
- `settings-external-changed` — emit oleh watcher file, import/reset legacy; diterima hook sync frontend.
- Slint Settings memuat ulang file kanonis melalui polling mtime; ia tidak menambah event Tauri.

### Settings Keys

Slint menggunakan catalog dari `SETTINGS.md`; key tetap berprefix `bloom-` dan nilai yang ditulis tetap string. Key tema yang utama:

| Key | Tipe/default di `SETTINGS.md` |
|---|---|
| `bloom-theme-mode` | enum string / `"dark"` |
| `bloom-theme-color` | hex string / `"#007aff"` |
| `bloom-theme-text-color` | hex string / `"#ffffff"` |
| `bloom-theme-accent-color` | hex string / `"#e2869b"` |
| `bloom-theme-opacity` | float string / `"0.80"` |
| `bloom-theme-saturation` | float string / `"0.50"` |
| `bloom-theme-brightness` | float string / `"0.15"` |
| `bloom-scale` | float string / `"1.0"` |
| `bloom-auto-update` | boolean string / `"false"` |

Autostart menggunakan HKCU Run/StartupApproved dan tidak membuat key Settings baru. About membuka GitHub Releases; itu bukan updater. Theme membaca `bloom-performance-mode` bila tersedia untuk opacity tampilan, tanpa menambah key baru.

## File Inventory

### Rust / Slint

- `crates/ethra-app/src/settings.rs` — catalog, persistence bridge, polling, reset/import/export, theme palette, autostart dan About action.
- `crates/ethra-app/src/main.rs` — `--settings`, tray lifecycle, hide/show, OLE STA dan native window setup.
- `crates/ethra-win32/src/autostart.rs` — registry-backed startup toggle dengan validasi executable.
- `crates/ethra-core/src/settings.rs` — document JSON dan cross-process file lock.
- `ui/windows/settings.slint` — enam tab, entry renderer, callbacks dan status feedback.
- `ui/components/settings_controls.slint` — kontrol reusable.
- `ui/theme/tokens.slint` — palette/token yang diisi oleh host.

### React legacy

- `src/Settings.tsx`, `src/Settings.css` — window Settings Tauri dan enam tab.
- `src/settings/*`, `src/theme.ts`, `src/hooks/useSettingsSync.ts` — hook state, persistensi, event sync dan perilaku tema legacy.
- `SETTINGS.md` — daftar key/default/deskripsi resmi.

## Key Functions, Invariants & Known Gotchas

- Perubahan Settings Slint memakai `lock_settings_file` dan menulis ke dokumen kanonis; key asing/nested value tetap terpelihara dan reset hanya membuang preferensi Bloom.
- Refresh tema berjalan saat load, save, reset, import dan reload eksternal. Adaptive mengambil accent dari Windows AccentPalette, DWM registry, lalu DwmGetColorizationColor; bila tidak tersedia, fallback dark.
- Slint melakukan polling external file; Tauri/React tetap memakai event dan watcher yang sudah ada. Jangan menambahkan key atau mengubah nilai string tanpa memperbarui `SETTINGS.md` dan compatibility tests.
- `View Releases` hanya membuka halaman GitHub Releases. Jangan dokumentasikan sebagai pemeriksaan atau instalasi updater.
- Autostart tidak boleh mendaftarkan executable debug atau `ethra-app.exe`; layanan hanya menerima `bloom.exe` di lokasi instalasi yang valid.
- Smoke manual untuk interaksi enam tab, theme appearance, native file dialogs, tray hide/show, autostart dan lifecycle belum dilakukan; QA software tidak membuktikan tampilan/runtime Windows.

## Change Log

- [2026-12-14] [REFACTOR] Settings Slint enam tab, bridge, import/export/reset, autostart/About dan theme light/dark/custom/adaptive ditutup pada software gate. Checkpoint theme: `c77c6ea`; gate manual Windows masih pending.
