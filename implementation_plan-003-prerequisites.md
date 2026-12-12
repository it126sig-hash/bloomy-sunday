---
UserFacing: true
RequestFeedback: true
Summary: Rencana menyelesaikan fondasi Slint Fase 0–3 yang menjadi prasyarat sebelum migrasi Notch.
---

# Plan #003 — Menuntaskan Prasyarat Slint Sebelum Notch

## 1. Identitas Plan

- **Tanggal Plan:** `2026-12-12`
- **Urutan Plan:** `#003`
- **Modul/Surface:** `slint-migration`
- **Mode & Tier:** `REFACTOR` | `FULL`
- **Rujukan:** [`docs/slint-migration-plan.md`](docs/slint-migration-plan.md), Fase 0–3
- **Inventaris:** [`docs/code-inventory.md`](docs/code-inventory.md)
- **Work doc setelah persetujuan:** `docs/2026-12-12-003-slint-prerequisites.md`
- **Status:** Disetujui; implementasi berjalan

## 2. Tujuan & Masalah

Menutup gap teknis dan arsitektur Slint yang harus lulus sebelum Notch dimigrasikan. Audit terkini menemukan workspace `ethra-core`, `ethra-win32`, dan `ethra-overlay`, tanpa `ethra-app`/`bloom-app`; `src-tauri` masih menjalankan Overlay Slint sebagai sidecar. PoC multi-window, tray, Mica, dan matriks renderer belum terbukti. Fase 1 baru parsial, Settings Slint belum ada, dan Overlay Slint baru mencakup sebagian fitur.

Plan ini mempertahankan aplikasi Tauri saat ini selama migrasi bertahap. Notch belum termasuk scope #003; setelah gate Fase 0–3 lulus, pekerjaan Notch dilanjutkan sebagai #002.

## 3. Keputusan yang Perlu Review User

> [!IMPORTANT]
> 1. Rekomendasi nama target: pertahankan crate `ethra-core`, `ethra-win32`, `ethra-overlay`, dan tambahkan `ethra-app`; jangan rename crate atau key `bloom-*` selama pekerjaan prasyarat.
> 2. Rekomendasi hosting: `ethra-app` menjadi host Slint untuk jendela Slint berikutnya; Tauri tetap menjadi aplikasi aktif/legacy selama migrasi dan tidak dihapus sebelum Fase 7. Sidecar Overlay sekarang dipertahankan sampai host Slint baru siap mengambil alih.
> 3. Fase 1 pada roadmap cukup besar. Plan ini tetap mencakup decoupling seluruh domain yang tercantum di roadmap, dipecah menjadi subfase kecil; domain yang belum dikonsumsi Settings/Overlay tetap diuji dan dipindahkan ke crate yang sesuai sebelum Fase 1 ditutup.
> 4. Renderer tidak dipilih dari asumsi roadmap: Overlay sekarang memakai Winit + software renderer karena femtovg kehilangan alpha setelah resize. Fase 0 menguji ulang software renderer dan alternatif yang kompatibel, lalu mengunci hasil empiris.

## 4. Blast Radius

- **Aplikasi aktif:** `src-tauri/src/main.rs` membuat dan menghentikan proses `ethra-overlay`; lifecycle sidecar harus tetap aman sampai host Slint baru siap.
- **Workspace Slint:** root `Cargo.toml`; `crates/ethra-core`, `crates/ethra-win32`, `crates/ethra-overlay`; `ui/theme/tokens.slint`, `ui/panels/*`, `ui/windows/overlay.slint`. Tambahan yang direncanakan: `crates/ethra-app`, Settings UI/bridge, serta event dan domain yang belum dipindah.
- **Kontrak data:** `SETTINGS.md` dan `%APPDATA%/bloom/settings.json` adalah sumber kompatibilitas; nama key `bloom-*` dan nilai string harus tetap. `EthraSettings` sekarang hanya memetakan sebagian kecil settings overlay.
- **Kontrak event/window:** `OverlayHudEvent` sudah ada, tetapi belum ada `ShellEvent`/EventBus bersama, `EventSink`, atau `WindowController`. Event worker ke Slint harus tetap masuk ke event loop UI dengan aman.
- **Win32 safety:** perubahan menyentuh HWND, click-through, hook, AppBar/taskbar, single instance dan lifecycle. Shutdown/restart/crash wajib memulihkan taskbar dan melepas AppBar; gunakan `BLOOM_DEV_KEEP_TASKBAR=1` saat pengembangan.
- **Callers lama:** perintah/event Tauri tetap aktif selama tahap side-by-side. Migrasi tidak boleh memutus pemanggil React yang masih menjadi jalur produksi.

## 5. File Inventory

### Yang sudah ada dan akan diperluas

| File/area | Kondisi saat ini | Tujuan |
|---|---|---|
| `Cargo.toml`, `crates/ethra-core/Cargo.toml`, `crates/ethra-win32/Cargo.toml`, `crates/ethra-overlay/Cargo.toml` | Workspace Slint dengan tiga crate `ethra-*` | Tambahkan host `ethra-app` dan dependensi per domain setelah spike |
| `crates/ethra-core/src/{alttab,audio,settings,types}.rs` | Fondasi parsial; settings fokus Overlay | Tambahkan event, model, store/settings lengkap dan domain core yang dipindahkan |
| `crates/ethra-win32/src/{alttab,audio,brightness,icon,mouse,peek,window}.rs` | Domain Win32 parsial | Lengkapi window controller, hook, AppBar/taskbar, media, Shelf/OLE, notifikasi, tray dan domain roadmap |
| `crates/ethra-overlay/{build.rs,src/main.rs,src/models.rs,src/bridge/*}` | Sidecar Slint dengan Alt+Tab, controls, splash | Lengkapi Overlay, verifikasi native window, dan integrasikan melalui host Slint target |
| `ui/theme/tokens.slint`, `ui/panels/{alttab,controls_osd,screen_corners,splash}.slint`, `ui/windows/overlay.slint` | Theme dan sebagian panel Overlay | Komponen bersama + Settings/Overlay penuh |
| `src-tauri/src/main.rs`, `services.rs`, `commands.rs`, `utils.rs`, domain Rust lain | Tauri tetap sumber produksi dan sebagian besar Win32 | Port bertahap ke crate target, pertahankan kompatibilitas selama side-by-side |
| `src/Settings.tsx`, `src/settings/*`, `src/Overlay.tsx`, `src/components/AltTab.tsx`, `SETTINGS.md` | Sumber perilaku dan data saat ini | Referensi parity saat migrasi; jangan hapus sebelum cutover Fase 7 |

### File target utama

`crates/ethra-app/{Cargo.toml,build.rs,src/main.rs,src/windows.rs,src/bridge/*}`; `crates/ethra-core/src/*`; `crates/ethra-win32/src/*`; `ui/theme/*`, `ui/components/*`, `ui/panels/*`, `ui/windows/settings.slint`, `ui/windows/overlay.slint`; dokumentasi `docs/code-inventory.md`, `docs/slint-migration-plan.md`, `docs/modules/settings/MODULE.md`, `docs/modules/overlay/MODULE.md`, `docs/work-log.md` setelah tahap terkait lulus.

## 6. Perubahan & Kontrak Publik

- Tetap gunakan nama setting dan format string di `settings.json`; `SETTINGS.md` menjadi acuan jumlah dan tipe default, termasuk seluruh 87 key.
- Tambahkan event bertipe serta `EventSink`/`WindowController`; jangan menggunakan string event bebas antar worker dan UI.
- Slint memegang event loop di main thread; operasi async berjalan di Tokio worker; Win32 hook tetap di thread/message pump yang sesuai; komunikasi ke UI melalui dispatcher aman.
- Tauri dan React tetap berfungsi selama fase side-by-side. Cutover/hapus legacy bukan bagian pekerjaan ini.
- `ethra-app` bertahap mengambil alih lifecycle jendela Slint; tidak boleh meluncurkan dua Overlay bersamaan atau meninggalkan sidecar zombie.
- Fitur, dependensi Win32, dan perubahan crate diverifikasi terhadap Cargo workspace dan `windows` feature list. Tidak menambah key settings kecuali kebutuhan disetujui dan didokumentasikan.

## 7. Fase Eksekusi Kecil

Semua fase baru dimulai setelah plan disetujui. Tiap subfase menyentuh maksimum 1–4 file, punya exit criteria sendiri, dan mendapat checkpoint commit oleh Orchestrator setelah verifikasi lulus.

| Fase | Lingkup / subset file (maks. 4 per subfase) | Agen | Exit criteria → verifikasi | Checkpoint |
|---|---|---|---|---|
| **A — Arsitektur & kontrak migrasi** | (A1) dokumentasikan crate/host/cutover aktual di `docs/slint-migration-plan.md` + `docs/code-inventory.md`; (A2) scaffold `ethra-app` dan update workspace/manifests bila arsitektur disetujui | `bloom-explorer`, `bloom-rust`, `bloom-docs` sesuai subfase | Host/caller sidecar jelas, workspace graph konsisten, app legacy tetap dapat dijalankan; `cargo check --workspace` | `docs/refactor: [Fase A] selaraskan host Slint` |
| **B — PoC Slint Windows** | (B1) dua window, transparent/frameless/topmost, click-through dan renderer; (B2a1) Mica pada host; (B2a2) native move area untuk window frameless; (B2b) tray/muda dan event loop; (B3) RGBA/SharedPixelBuffer dan keputusan renderer/backdrop — tiap subfase 1–4 file | `bloom-rust` | Build/check/clippy; manual Windows 11: alpha tidak hitam/flicker, click-through on/off, tidak muncul di Alt-Tab/taskbar, tray dan Mica berfungsi; hasil dicatat | `feat(slint): [Fase B] validasi PoC Windows` |
| **C — Kontrak core & settings** | (C1) event enum/EventBus + sink; (C2) `WindowController`/model window; (C3) settings store kompatibel + pemetaan seluruh key; perubahan maksimal 4 file per subfase | `bloom-rust` | Unit tests event/settings, parsing dan round-trip settings, tidak kehilangan key unknown; `cargo test --workspace` dan `cargo check --workspace` | `refactor(core): [Fase C] bentuk kontrak runtime` |
| **D — Port domain backend** | Pecah D1 types/state/diagnostics/updater; D2 path/settings/weather/announcement/holiday; D3 window/hook/AppBar/taskbar cleanup; D4 audio/brightness/SMTC/FFT/icon/thumbnail; D5 notifications/Shelf/OLE/tray; D6 Wi-Fi/Bluetooth/dock extras. Tiap subfase 1–4 file, urutan dapat disesuaikan dependency | `bloom-rust` | `cargo check`, `cargo clippy --workspace --all-targets`, `cargo test --workspace`; zero `tauri::` di crate pure core/Win32; taskbar/AppBar lifecycle lulus review | `refactor(win32): [Fase Dn] port domain <nama>` |
| **E — Theme & komponen Settings** | (E1) token/theme; (E2) switch/slider/select/button/row/card/sidebar; komponen dan theme dipecah 1–4 file per subfase | `bloom-frontend` | Semua file Slint ter-compile; contoh komponen interaktif dan tema light/dark/scale tersambung ke model | `feat(settings): [Fase E] siapkan design system` |
| **F — Settings Slint & bridge** | (F1) window/sidebar + General/Appearance; (F2) Notch/Dock/Overlays/About; (F3) `ethra-app` settings bridge/store/import/export/reset/autostart/update/Mica/tray. Maks. 4 file per subfase | `bloom-frontend` + `bloom-rust` berurutan | Enam tab parity; perubahan persisten dan external file reload; import/export/reset; close menyembunyikan window; tray Quit bersih; `cargo check/test` | `feat(settings): [Fase F] migrasikan window Settings` |
| **G — Overlay UI & bridge** | (G1) OSD brightness/volume + splash; (G2) mixer app/session, ikon RGBA, volume rect/click-through; (G3) Alt+Tab thumbnail/cycle/confirm/close; (G4) native integration/host/lifecycle. Maks. 4 file per subfase | `bloom-rust` + `bloom-frontend` berurutan | Hardware OSD dan native OSD suppression; mixer interaktif; Alt+Tab tidak nyangkut; area kosong tembus klik; sidecar/host lifecycle aman; `cargo check/clippy/test` | `feat(overlay): [Fase G] lengkapi Slint Overlay` |
| **H — QA independen & docs** | Audit akhir; update module docs, inventory, work doc dan work log. Tiap subfase docs maksimal 4 file | `bloom-qa`, lalu `bloom-docs` | QA PASS; manual checklist Windows tuntas; `git diff --check`; docs sesuai implementasi dan status Tauri legacy jelas | `docs(slint): [Fase H] finalisasi prasyarat` |

## 8. Strategi QA & Docs

### Otomatis per fase

- Rust: `cargo check --workspace`, `cargo clippy --workspace --all-targets`, `cargo test --workspace` sesuai scope fase.
- Frontend Slint: build workspace (`cargo check`) dan runtime proof untuk perilaku yang tidak bisa dibuktikan compile-time.
- Audit callers/kontrak: CodeGraph untuk simbol Rust dan jalur sidecar; cek daftar settings lawas, event typed, dan taskbar/AppBar cleanup.
- Selalu `git diff --check`; jangan hapus atau ubah jalur React/Tauri produksi sebelum cutover terpisah.

### Manual Windows 11 wajib

1. PoC: dua window Slint, transparansi saat resize, topmost, Alt+Tab/taskbar exclusion, click-through dinamis, Mica, tray/menu, gambar RGBA.
2. Settings: keenam tab, tema/scale, save + reload file eksternal, import/export/reset, close/hide, Quit/restart.
3. Overlay: tombol hardware volume/brightness, native OSD, mixer dan click-through rect, live thumbnail Alt+Tab, keyboard release, splash.
4. Shutdown/restart/crash: taskbar pulih, AppBar lepas, tidak ada proses sidecar tertinggal. Pakai `BLOOM_DEV_KEEP_TASKBAR=1` saat eksperimen.

### Dokumentasi setelah QA PASS

- Perbarui `docs/code-inventory.md` dan `docs/slint-migration-plan.md` agar menyebut workspace `ethra-*` aktual, host `ethra-app`, serta status nyata Fase 0–3.
- Buat/perbarui `docs/modules/settings/MODULE.md` dan `docs/modules/overlay/MODULE.md`.
- Finalisasi `docs/2026-12-12-003-slint-prerequisites.md` dan tambahkan `#003` beserta rincian pekerjaan selesai ke `docs/work-log.md`.
- Sinkronkan `SETTINGS.md` hanya bila key/semantik berubah; target plan menjaga key existing.

## 9. Kriteria Lulus untuk Memulai Notch #002

Notch boleh dimulai setelah Fase A–H lulus, tersedia host Slint yang tervalidasi, settings tersimpan kompatibel, event/window contract siap, dan Overlay lolos QA/manual gate. Tauri/React tetap tersedia sebagai jalur legacy sampai strategi cutover Fase 7 disetujui dan diuji terpisah.
