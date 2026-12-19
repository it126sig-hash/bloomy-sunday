# Work Doc #030 — Fix Posisi Tepi Kiri & Tampilan Kapsul Dock Ethra

- **Tanggal:** `2026-12-19`
- **Urutan Plan:** `#030`
- **Mode / Tier:** `BUGFIX + UI_POLISH` / `FULL`
- **Base Commit:** `c1a599c`
- **Status Keseluruhan:** `COMPLETED`

## 1. Status Fase

| Fase | Ringkasan | Status | Checkpoint |
|---|---|---|---|
| Fase A | Fix posisi tepi kiri & style overlay Dock (`crates/ethra-app/src/dock.rs`) | `DONE` | `ea0a008` |
| Fase B | Redesign tampilan kapsul vertikal Dock (`ui/windows/dock.slint` + jam/divider `dock.rs`) | `DONE` | `e088ac8` |
| Fase C | QA independen (`bloom-qa`) | `DONE` | `PASS` |
| Fase D | Sinkronisasi docs (`docs/work-log.md`, `docs/modules/dock/MODULE.md`, finalisasi work doc) | `DONE` | pending |

## 2. Log Kemajuan & Temuan Debug

- Init: `Base Commit` = `c1a599c`. Dua file kotor unrelated di `crates/ethra-overlay/` tidak disentuh/di-stage.
- **Fase A (`ea0a008`):** `crates/ethra-app/src/dock.rs` memakai `apply_overlay_styles(hwnd)`, `set_position` awal sebelum `show()`, sinkronisasi `PhysicalPosition` + `SetWindowPos(..., SWP_FRAMECHANGED | SWP_NOACTIVATE)`, retry `TimerMode::Repeated` 120ms sampai 3 tick terverifikasi `GetWindowRect` (maks. 16 percobaan), dan log bila `DockAppBar::register_left` mengembalikan `left != monitor.left`. Verifikasi `cargo check/clippy/test --locked -p ethra-app` (53/53) & `git diff --check` PASS (hanya 2 warning Clippy lama di `audio.rs:143` dan `weather.rs:169`).
- **Fase B:** `ui/windows/dock.slint` didesain ulang menyerupai referensi Bloom (gambar 1): rail gelap dengan border kanan `1px`, logo Start 4-kotak biru, kapsul aplikasi membulat (`border-radius: 22px`, tinggi adaptif tanpa binding loop), indikator kiri `EthraTheme.accent` (pill untuk fokus, titik untuk running), highlight fokus lembut, garis pemisah pinned/running (`show-divider`), pin/unpin hover-only, label vertikal Desktop, chevron, kapsul system (Bluetooth/Wi-Fi/Battery/Sliders), jam vertikal (`clock-hour`/`clock-minute` via `GetLocalTime` 15s timer), lonceng notifikasi, dan tombol `×` halus hover-only. `cargo check/clippy/test --locked -p ethra-app` (53/53) & `git diff --check` PASS tanpa warning Slint/baru.

- **Fase C (QA `PASS`):** `cargo check/clippy/test --locked --workspace` lulus (205/205 tes), `git diff --check c1a599c..e088ac8` bersih, 6/6 SVG `@image-url` terverifikasi, invariant taskbar/AppBar `#029` utuh, dan tidak ada risiko `BorrowMutError` di timer startup/clock.

## 3. Checklist Verifikasi Manual (Windows)

- [ ] Dock menempel tepat di tepi kiri layar (`x = 0`) tanpa celah wallpaper.
- [ ] Bentuk visual kapsul aplikasi, indikator kiri accent, divider, label Desktop, kapsul system, jam vertikal, dan ikon bawah sesuai referensi Bloom (gambar 1).
- [ ] Taskbar native pulih saat Dock ditutup normal.

## 4. Ringkasan File Final

- `crates/ethra-app/src/dock.rs`
- `ui/windows/dock.slint`
- `docs/2026-12-19-030-dock-visual-edge-fix.md`
- `docs/work-log.md`
- `docs/modules/dock/MODULE.md`
