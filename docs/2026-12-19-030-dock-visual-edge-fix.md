# Work Doc #030 — Fix Posisi Tepi Kiri & Tampilan Kapsul Dock Ethra

- **Tanggal:** `2026-12-19`
- **Urutan Plan:** `#030`
- **Mode / Tier:** `BUGFIX + UI_POLISH` / `FULL`
- **Base Commit:** `c1a599c`
- **Status Keseluruhan:** `IN_PROGRESS`

## 1. Status Fase

| Fase | Ringkasan | Status | Checkpoint |
|---|---|---|---|
| Fase A | Fix posisi tepi kiri & style overlay Dock (`crates/ethra-app/src/dock.rs`) | `DONE` | pending |
| Fase B | Redesign tampilan kapsul vertikal Dock (`ui/windows/dock.slint` + jam/divider `dock.rs`) | `IN_PROGRESS` | — |
| Fase C | QA independen (`bloom-qa`) | `PENDING` | — |
| Fase D | Sinkronisasi docs (`docs/work-log.md`, `docs/modules/dock/MODULE.md`, finalisasi work doc) | `PENDING` | — |

## 2. Log Kemajuan & Temuan Debug

- Init: `Base Commit` = `c1a599c`. Dua file kotor unrelated di `crates/ethra-overlay/` tidak disentuh/di-stage.
- **Fase A:** `crates/ethra-app/src/dock.rs` memakai `apply_overlay_styles(hwnd)`, `set_position` awal sebelum `show()`, sinkronisasi `PhysicalPosition` + `SetWindowPos(..., SWP_FRAMECHANGED | SWP_NOACTIVATE)`, retry `TimerMode::Repeated` 120ms sampai 3 tick terverifikasi `GetWindowRect` (maks. 16 percobaan), dan log bila `DockAppBar::register_left` mengembalikan `left != monitor.left`. Verifikasi `cargo check/clippy/test --locked -p ethra-app` (53/53) & `git diff --check` PASS (hanya 2 warning Clippy lama di `audio.rs:143` dan `weather.rs:169`).

## 3. Checklist Verifikasi Manual (Windows)

- [ ] Dock menempel tepat di tepi kiri layar (`x = 0`) tanpa celah wallpaper.
- [ ] Bentuk visual kapsul aplikasi, indikator kiri accent, divider, label Desktop, kapsul system, jam vertikal, dan ikon bawah sesuai referensi Bloom (gambar 1).
- [ ] Taskbar native pulih saat Dock ditutup normal.

## 4. Ringkasan File Final

*(Diisi pada Fase D setelah QA PASS.)*
