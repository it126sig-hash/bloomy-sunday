# #003 (2026-12-13) — Log Progres & Debugging: Penyelesaian Fase C–D

- **Urutan Plan:** `#003` — kelanjutan plan aktif.
- **Tanggal Mulai:** `2026-12-13`
- **Base Commit:** `5cd71c3`
- **Modul / Surface Terkait:** `slint-migration`
- **Mode Tugas:** `REFACTOR`
- **Status Keseluruhan:** `IN_PROGRESS`

## 1. Tujuan

Melanjutkan penyelesaian backend migrasi Slint secara modular sambil menjaga kontrak Tauri selama transisi. Fase C sudah `DONE`; Fase D tetap berjalan sampai seluruh port domain dan gate backend akhir lulus.

## 2. Pelacak Progres per Fase

| Fase | Lingkup | Status | Checkpoint | Catatan |
|---|---|---|---|---|
| C | Fondasi EventSink, settings dan WindowController | `DONE` | `2fcb364` | Dicatat rinci di work doc #003 tanggal 2026-12-12. |
| D12a | DTO `ShelfPreview` di core dan re-export Tauri | `DONE` | `c85ed8f` | QA PASS; shape JSON kompatibel. |
| D12b | Dependency preview Win32 | `DONE` | `075095e` | Image codec dibatasi ke format Shelf; dependency Tauri dipertahankan. |
| D12b2 | Sinkronisasi `src-tauri/Cargo.lock` untuk dependency crate Win32 | `DONE` | `f2116ef` | Lock hanya menambahkan base64/image/zip untuk `ethra-win32`; Tauri locked check/test lulus. |
| D12c | Service preview di Win32 dan adapter data URI Tauri | `DONE` | `109739b` | Workspace 95 tes/check/Clippy; Tauri 43 lulus/1 ignored/check; Explorer/PDF runtime smoke belum dilakukan. |
| D12d | Layanan native OLE drag-in dengan EventSink | `DONE` | `cbb1c4d` | Workspace 98 tes/check/Clippy; Tauri 43 lulus/1 ignored/check/test; live HWND smoke masih pending. |
| D12d2 | Perlakukan HWND mati sebagai OLE target yang sudah dicabut OS | `DONE` | `c3f0a77` | Live revoke gagal tetap retryable; `IsWindow`/`Revoke` race non-atomic; live HWND smoke masih pending. |
| D12e | Adapter Tauri dan lifecycle OLE drag-in | `DONE` | `4436207` | EventSink + owner main-STA; setup awal/tertunda dan stop sebelum teardown. Live OLE/WebView2 smoke pending; callback stop yang timeout 3 detik tidak dibatalkan, Exit fallback mencoba ulang. |
| D12f | Audit drag-out; native `DoDragDrop` ditunda | `DONE (audit)` | `audit` | `startDrag` contract dipetakan; pertahankan `tauri-plugin-drag` sampai Shelf UI Slint terintegrasi dan smoke Windows lulus. Gate software D12 selesai; live OLE/WebView2 smoke tetap pending terpisah. |
| D12 | Gate software Shelf | `DONE (software)` | `docs #53` | Semua D12a–D12f software gates/QA PASS; live OLE/WebView2 smoke masih menjadi pemeriksaan manual terpisah. |
| D13a | DTO/helper pure DockExtra di core, re-export Tauri | `DONE` | `0be7446` | QA PASS; operasi open/eject dan enumerasi Win32 belum dipindahkan; konstanta tipe drive memiliki coupling semantik kecil yang diterima. |
| D13b | Listing folder/drive dan ikon ke service Win32 | `DONE` | `75c074b` | Enumerasi dan ikon berada di service; open/eject diadapter pada D13c. |
| D13c | Open/eject DockExtra melalui service Win32 | `DONE` | `2bab50f` | Tauri command menjadi dispatcher tipis; runtime Windows smoke drive/network/icons/recycle-bin/open/eject masih pending. |
| D13 | Gate software Dock Extras | `DONE (software)` | `2bab50f` | D13a–D13c software gates PASS; runtime Windows smoke tetap manual dan pending. |
| D14a | DTO `TrayApp` di core dan Tauri re-export | `DONE` | `15bc000` | `TrayApp` core mempertahankan `name`, `path`, `tray_ids`, `window_handles`; JSON tests mencakup data kosong dan terisi. QA PASS; workspace 110 tes/check/Clippy, Tauri check dan 39 lulus/1 ignored. Rustfmt terarah core/lib; drift fmt lama Tauri tray tidak disentuh. |
| D14b | Discovery/enumeration tray ke Win32 | `DONE` | `5ece1cd` | Service Win32 bebas Tauri; resolver nama diinjeksi; discovery window/registry, validasi GUID/UID, filtering, grouping/order dipindahkan. QA PASS; workspace 111 tes/check/Clippy, Tauri 38 lulus/1 ignored. Runtime smoke medium-integrity pending. |
| D14c1 | TrayHost, exposure Explorer dan activation UIA | `DONE` | `ba47235` | Win32 memiliki host interface, exposure guard dan activation UIA; adapter Tauri tetap menyediakan state/naming. QA PASS; workspace 111 tes, Tauri 38 lulus/1 ignored; Clippy Tauri menyisakan 11 warning lama di file lain. Smoke medium-integrity pending. |
| D14c2 | Context-menu placement/wait/focus fallback | `DONE` | `3c6f4e1` | Native context-menu interaction pindah ke Win32; implementasi duplikat Tauri dihapus, wrapper command dan host adapter dipertahankan. QA PASS; workspace/Tauri check, Clippy, tests dan diff-check lulus; Win32 50 tes. |
| D14 | Gate software tray + smoke Windows | `DONE (software; smoke pending)` | `3c6f4e1` | D14a–D14c2 software gates lulus. Smoke medium-integrity masih wajib: Explorer tray, grouping/order, promoted/overflow, activation/menu dan cleanup. |
| D15a | Per-app audio session service dan adapter command | `DONE` | `c78d2cd` | Shared Win32 service mengenumerasi semua active render endpoints dan menangani volume/mute; Slint memakai API legacy yang sama dan wrapper Tauri tetap kompatibel. QA PASS; workspace/Tauri check, Clippy dan tests lulus. Assertion diagnostics lama gagal sekali secara transient, lalu test terarah dan full rerun lulus. Smoke audio multi-device masih pending. |
| D15b | Brightness writer Win32 service dan adapter channel Tauri | `DONE` | `cf7f410` | WMI internal dan DXVA2/DDC/CI monitor eksternal dipindahkan ke `ethra-win32::brightness`; feature `Win32_System_Wmi` ditambahkan scoped. Sender, coalescing nilai terbaru, clamp 0–100, kontrak event/command dan pembersihan handle dipertahankan. QA PASS; workspace/Tauri check, Clippy, tests dan diff-check lulus; Tauri Clippy memiliki 8 warning lama. Smoke panel WMI internal dan brightness eksternal masih pending. |
| D16 | Service capture thumbnail HWND ke Win32 | `DONE` | `9dacfb1` | PrintWindow/GDI capture dipindahkan ke `ethra-win32::thumbnail`; utility Tauri tipis, tiga caller/cache tetap sama, handle dikelola RAII. WIC HBITMAP icon helper tetap terpisah. QA final PASS; workspace 4/58/50 tests, Tauri 37 passed/1 ignored; 7 warning Clippy Tauri lama. Smoke thumbnail Windows manual masih pending. |
| D17 | Gate software backend Fase D | `DONE (software; manual smoke pending)` | `37f6b87` | Independent Explorer dan QA PASS; audit command/shutdown selesai, console handler memakai AppHandle untuk release AppBars, Exit menandai shutdown sebelum cleanup. Workspace 4/58/50; Tauri 37 passed/1 ignored; check/Clippy/tests/diff-check lulus; 7 warning Tauri Clippy pre-existing. Semua Windows manual smokes tetap pending. |

## 3. Log Progres & Debugging

### 2026-12-14 — Rencana lanjutan Fase D (#003)
- **Tanggal / urutan plan:** `2026-12-14`, `#003`.
- **Langkah berurutan:** 1) D15a samakan layanan per-app audio di Win32 dengan Tauri (semua active render endpoint), lalu delegasikan tiga command tanpa mengubah signature/payload; 2) D15b pindahkan writer brightness WMI/DXVA2 ke Win32 sambil menjaga channel/event lifecycle; 3) D16 port capture HWND PrintWindow/GDI/PNG ke Win32 dan pertahankan kontrak tiga caller; 4) D17 audit/gate seluruh backend software, sementara smoke Windows D13/D14 dan domain hardware tetap pending sampai diverifikasi manual.
- **Batas:** setiap subfase tetap 1–4 file, QA independen PASS sebelum docs/checkpoint. Perbedaan cakupan endpoint audio adalah parity requirement eksplisit.

### 2026-12-14 — Rincian D15b — Brightness writer
- **Tanggal / urutan plan:** `2026-12-14`, `#003`.
- **Langkah berurutan:** 1) pertahankan `set_brightness` command sebagai pemilik state/event dan `BRIGHTNESS_SENDER`; 2) pindahkan receiver worker, WMI internal-panel write, physical-monitor DXVA2 enumeration/set/destroy ke `ethra-win32::brightness`; 3) jaga coalescing nilai terbaru dan batas 0–100; 4) verifikasi workspace/Tauri check, Clippy, tests, QA callers, serta catat smoke panel internal dan monitor eksternal sebagai manual.
- **Batas file:** `crates/ethra-win32/Cargo.toml` (fitur WMI scoped), `crates/ethra-win32/src/brightness.rs`, `src-tauri/src/services.rs`; jangan mengubah kontrak IPC atau command pada `commands.rs`.

### 2026-12-14 — Rencana penutupan D17
- **Tanggal / urutan plan:** `2026-12-14`, `#003` (lanjutan audit akhir).
- **Langkah berurutan:** 1) hapus anotasi IPC dari helper `get_windows_accent_color` yang hanya dipakai Rust internal; 2) samakan urutan shutdown console dan `RunEvent::Exit` agar menandai `SHUTTING_DOWN` sebelum menghentikan worker, melepaskan AppBar, dan memulihkan taskbar; 3) jalankan ulang audit CodeGraph dan QA independen workspace/Tauri; 4) tandai gate software selesai dan pertahankan semua smoke Windows sebagai pekerjaan manual terpisah.
- **Temuan awal:** seluruh check, Clippy, tes dan `git diff --check` lulus, tetapi audit menemukan helper beranotasi command tanpa kebutuhan IPC dan console-control belum melepas AppBar secara eksplisit. D17 tetap terbuka sampai temuan ditutup serta QA ulang PASS.

### 2026-12-14 — Rincian D16 — Capture thumbnail HWND
- **Tanggal / urutan plan:** `2026-12-14`, `#003`.
- **Langkah berurutan:** 1) pindahkan capture `PrintWindow` dengan batas frame DWM/fallback `GetWindowRect` dan `WINDOWPLACEMENT`; 2) pertahankan batas dimensi, GetDIBits BGRA→RGBA/opaque alpha, resize Triangle, PNG dan `data:image/png;base64` contract; 3) jaga cleanup GDI pada jalur sukses/gagal; 4) jadikan utility Tauri delegator dan pastikan ketiga caller tetap memakai cache/timestamp yang sama.
- **Batas file:** `crates/ethra-win32/src/thumbnail.rs` (baru), `crates/ethra-win32/src/lib.rs`, `src-tauri/src/utils.rs`; WIC helpers ikon `icon_to_base64`/`hbitmap_to_base64` tidak termasuk fase ini.

### 2026-12-13 — D12a — DTO ShelfPreview (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/shelf.rs`, `crates/ethra-core/src/lib.rs`, `src-tauri/src/shelf_preview.rs`.
- **Implementasi:** DTO preview dipindahkan ke core; path Tauri lama tetap diekspor ulang.
- **Verifikasi:** QA PASS; workspace 88 tes/check/Clippy, Tauri 45 lulus/1 ignored/check, rustfmt terarah dan `git diff --check` lulus. **Commit:** `c85ed8f`.

### 2026-12-13 — D12b — Dependency preview Win32 (`bloom-rust` + `bloom-qa`)
- **File:** `Cargo.toml`, `crates/ethra-win32/Cargo.toml`, `Cargo.lock`.
- **Implementasi:** Menambahkan dependency workspace base64/image/zip dan fitur Windows PDF/Storage untuk crate Win32; codec image dibatasi ke PNG/JPEG/GIF/WebP/BMP/ICO/TIFF. Manifest/lock Tauri tidak berubah.
- **Verifikasi:** QA PASS; workspace check/Clippy dan 88 tes lulus; diff-check lulus. `cargo fmt --all -- --check` menemukan drift format lama di file Rust luar scope. **Commit:** `075095e`.

### 2026-12-13 — D12b2 — Sinkronisasi lock Tauri (`bloom-rust` + `bloom-qa`)
- **File:** `src-tauri/Cargo.lock`.
- **Implementasi:** Menyinkronkan lockfile host Tauri dengan dependency base64/image/zip yang digunakan `ethra-win32`.
- **Verifikasi:** QA PASS; Tauri `cargo check --locked` dan test (43 lulus/1 ignored), serta `git diff --check` lulus. **Commit:** `f2116ef`.

### 2026-12-13 — D12c — Service preview Shelf (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/{shelf_preview,icon,lib}.rs`, `src-tauri/src/shelf_preview.rs`.
- **Implementasi:** Generator preview berpindah ke `ethra-win32`; adapter Tauri mempertahankan DTO dan data URI PNG, dengan konversi HBITMAP→RGBA dari helper icon bersama.
- **Verifikasi:** QA PASS; workspace check/Clippy dan 95 tes, Tauri check dan 43 lulus/1 ignored, rustfmt terarah serta diff-check lulus. Explorer/PDF runtime smoke belum dilakukan. **Commit:** `109739b`.

### 2026-12-13 — D12d — Layanan native OLE drag-in (`bloom-rust` + `bloom-qa`)
- **File:** `Cargo.toml`, `crates/ethra-win32/src/{shelf,lib}.rs`.
- **Implementasi:** OLE drop target dipindahkan ke service Win32; menerima drop file/teks dan mengirim event Shelf melalui `EventSink`. Adapter Tauri dan lifecycle HWND masih D12e.
- **Verifikasi:** QA PASS; workspace check/Clippy dan 98 tes, Tauri check/test (43 lulus/1 ignored), rustfmt terarah dan diff-check lulus. Live HWND smoke pending. **Commit:** `cbb1c4d`.

### 2026-12-13 — D12d2 — Revoke HWND Shelf usang (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/shelf.rs`.
- **Implementasi:** Jika `IsWindow` false, OS dianggap telah mencabut target; kegagalan revoke pada HWND hidup mempertahankan owner agar stop dapat dicoba ulang. Pemeriksaan `IsWindow` dan revoke tidak atomik.
- **Verifikasi:** QA PASS; workspace check/Clippy dan 99 tes (4 app, 52 core, 43 Win32), rustfmt terarah dan diff-check lulus. Live HWND smoke masih pending. **Commit:** `c3f0a77`.

### 2026-12-13 — D12e — Adapter Tauri dan lifecycle OLE drag-in (`bloom-rust` + `bloom-qa`)
- **File:** `src-tauri/src/{shelf,commands,main,updater}.rs`.
- **Implementasi:** AppHandle EventSink dan owner TLS main-STA menangani registrasi awal/tertunda; jalur teardown melakukan stop terarah sebelum cleanup. Dispatch stop dibatasi 3 detik, tetapi timeout tidak membatalkan callback yang sudah dijadwalkan; Exit fallback mencoba stop ulang.
- **Verifikasi:** QA PASS; workspace check/Clippy/99 tes, Tauri check dan 43 lulus/1 ignored; ada 13 warning Clippy Tauri lama. Diff-check lulus. Live OLE/WebView2 smoke pending. **Commit:** `4436207`.

### 2026-12-13 — D12f — Audit drag-out Shelf (`bloom-explorer` + `bloom-qa`)
- **File:** Audit read-only `src/App.tsx`, `src-tauri/src/main.rs`, `src-tauri/Cargo.toml`, `package.json`, `bun.lock`.
- **Temuan/keputusan:** `startDrag` hanya mengirim file; native `DoDragDrop` ditunda sampai UI Shelf Slint terintegrasi dan smoke Windows lulus. `tauri-plugin-drag` dipertahankan.
- **Verifikasi:** QA PASS atas caller/kontrak: pointer kiri capture dengan threshold 6 px, path file terpilih atau satu path, thumbnail/fallback icon, completion menutup notch kecuali self-drop, listener menekan self-enter dan mendeduplikasi path. Plugin tetap diimport/diinisialisasi dan tercatat di manifest/lock. Live OLE/WebView2 smoke tetap pending; checkpoint `audit` (tanpa perubahan kode).

### 2026-12-13 — D12 — Gate software Shelf ditutup (`bloom-qa` + `bloom-docs`)
- **Cakupan:** D12a–D12f software gates selesai; D12f hanya audit. Tidak ada perubahan kode pada sinkronisasi gate ini.
- **Verifikasi:** QA PASS semua subfase; live OLE/WebView2 smoke tetap terpisah dan pending sesuai gate manual. D13a ditambahkan sebagai subfase TODO tiga file untuk DTO/helper pure DockExtra, sebelum operasi Win32 D13.

### 2026-12-13 — D13a — DTO/helper pure DockExtra (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/dock_extras.rs`, `crates/ethra-core/src/lib.rs`, `src-tauri/src/dock_extras.rs`.
- **Implementasi:** `DockExtra`, `CustomFolder`, parsing folder/enabled IDs, dan label drive dipindah ke core; path Tauri lama tetap tersedia lewat re-export. Konstanta tipe drive menjadi coupling semantik kecil yang diterima.
- **Verifikasi:** QA PASS; workspace check/Clippy/103 tes, Tauri check dan 39 lulus/1 ignored; precedence test terarah, rustfmt dan diff-check lulus. Clippy Tauri tetap memiliki 13 warning lama. **Commit:** `0be7446`.

### 2026-12-13 — D13b — Listing dan ikon DockExtra (`bloom-rust` + `bloom-qa`)
- **File:** `Cargo.toml`, `crates/ethra-win32/src/{dock_extras,lib}.rs`, `src-tauri/src/dock_extras.rs`.
- **Implementasi:** Listing drive/folder/custom folder, recycle-bin entry, ikon shell dan caching dipindahkan ke service Win32; command Tauri mendelegasikan enumerasi dan tetap menangani open/eject. Workspace mengaktifkan fitur `Win32_NetworkManagement_WNet` untuk mapped drive.
- **Verifikasi:** QA PASS; workspace check/Clippy/106 tes, Tauri check dan 39 lulus/1 ignored, rustfmt terarah dan diff-check. Runtime Windows smoke drive/network/icons/recycle-bin masih pending. **Commit:** `75c074b`.

### 2026-12-14 — D13c — Open/eject DockExtra (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/dock_extras.rs`, `src-tauri/src/dock_extras.rs`.
- **Implementasi:** Operasi open/eject dipindahkan ke service `ethra-win32`; command Tauri menjadi dispatcher tipis.
- **Verifikasi:** QA PASS; workspace check/Clippy dan 108 tes, Tauri check dan 39 lulus/1 ignored, rustfmt serta diff-check lulus. Runtime Windows smoke drive/network/icons/recycle-bin/open/eject masih pending. **Commit:** `2bab50f`.

### 2026-12-14 — D13 — Gate software Dock Extras ditutup (`bloom-qa` + `bloom-docs`)
- **Cakupan:** D13a–D13c melewati software gates. Tidak ada perubahan kode pada sinkronisasi gate ini.
- **Verifikasi:** QA PASS; runtime Windows smoke untuk drive/network/icons/recycle-bin/open/eject tetap menjadi pemeriksaan manual terpisah dan belum dilakukan.

### 2026-12-14 — Revisi rencana D14c Tray (#003)
- **Cakupan:** D14c dipecah setelah upaya transfer mekanis dihentikan sebelum service Win32 ditulis; kedua file dikembalikan ke checkpoint D14b sehingga tidak ada kode D14c tertinggal. Pemecahan menjaga tiap tahap compileable dan menghindari API sementara.
- **Urutan/batas file:** D14c1 memindahkan `TrayHost`, guard exposure Explorer dan activation UIA (2 file); D14c2 memindahkan context-menu placement/wait/focus fallback serta menghapus duplikasi Tauri (2 file). `src-tauri/src/commands.rs` tidak perlu berubah; wrapper command dipertahankan. Exit criteria ada di [implementation plan #003](../implementation_plan-003-cd-completion.md).
- **Smoke wajib:** setelah D14c2, gunakan medium-integrity dan cek Explorer tray, grouping/order, promoted/overflow, activation/menu, serta cleanup tanpa perubahan taskbar/exposure tertinggal.

### 2026-12-14 — D14c1 — TrayHost, exposure dan activation (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/tray.rs`, `src-tauri/src/tray.rs`.
- **Implementasi:** Win32 menambahkan `TrayHost`, `TrayExposure` dengan cleanup RAII, pencarian target UIA, dan activation Invoke → LegacyIAccessible → mouse fallback. Tauri memasok status shutdown/taskbar, rect tersimpan, process/name resolver, dan tetap menangani context menu untuk D14c2.
- **Verifikasi:** QA PASS; workspace check/Clippy/111 tes, Tauri check/Clippy/test (38 lulus/1 ignored), 11 warning Clippy lama di file lain, rustfmt terarah dan diff-check lulus. Smoke medium-integrity masih pending. **Commit:** `ba47235`.

### 2026-12-14 — D14a — DTO TrayApp (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-core/src/tray.rs`, `crates/ethra-core/src/lib.rs`, `src-tauri/src/tray.rs`.
- **Implementasi:** DTO `TrayApp` dan JSON serialization tests berada di core; path `src-tauri::tray::TrayApp` tetap tersedia lewat compatibility re-export. Field JSON `name`, `path`, `tray_ids`, `window_handles` dipertahankan; discovery/enumeration belum dipindahkan.
- **Verifikasi:** QA PASS; workspace check/Clippy dan 110 tes, Tauri check dan 39 lulus/1 ignored. Rustfmt terarah pada core/lib; drift fmt lama pada file Tauri tray dibiarkan. **Commit:** `15bc000`.

### 2026-12-14 — D14b — Discovery/enumeration tray (`bloom-rust` + `bloom-qa`)
- **File:** `Cargo.toml`, `crates/ethra-win32/src/{tray,lib}.rs`, `src-tauri/src/tray.rs`.
- **Implementasi:** Registry/window discovery dan tray enumeration dipindahkan ke Win32; adapter Tauri menginjeksi `app_display_name`. Service memvalidasi IconGuid/UID terhadap window live, menutup handle registry/process, mengecualikan icon proses sendiri/Explorer, mengelompokkan path case-insensitive dan mengurutkan hasil berdasarkan path. Interaksi UIA lama tetap di Tauri untuk D14c.
- **Verifikasi:** QA PASS; workspace check/Clippy dan 111 tes, Tauri check dan 38 lulus/1 ignored, diff-check lulus. Rustfmt terarah modul Win32 baru; drift lama pada UIA Tauri tidak disentuh. Smoke discovery/grouping medium-integrity masih pending. **Commit:** `5ece1cd`.

### 2026-12-14 — D14c1 — TrayHost, exposure dan activation UIA (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/tray.rs`, `src-tauri/src/tray.rs`.
- **Implementasi:** `ethra-win32::tray` kini memiliki `TrayHost`, guard exposure Explorer dan aktivasi tray melalui UI Automation dengan fallback Invoke → LegacyIAccessible → mouse. Guard interaksi tetap atomik; cleanup memulihkan exposure/taskbar dan state pada jalur sukses maupun error. Adapter Tauri tetap memasok state host dan resolver nama. Menu konteks tetap di Tauri dan menjadi cakupan D14c2.
- **Verifikasi:** QA PASS; workspace check/Clippy dan 111 tes, Tauri check/test (38 lulus/1 ignored), Clippy lulus dengan 11 warning lama pada file lain, serta `git diff --check` lulus. Smoke Windows pada medium-integrity masih pending. **Commit:** `ba47235`.

### 2026-12-14 — D14c2 — Native context menu tray (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/tray.rs`, `src-tauri/src/tray.rs`.
- **Implementasi:** Penempatan context menu, penantian menu tutup dan fallback fokus sekarang berada di `ethra-win32::tray`; duplikasi interaction native di adapter Tauri dihapus. Adapter `TrayHost` dan wrapper command tetap mempertahankan state dan kontrak IPC lama.
- **Verifikasi:** QA PASS; workspace/Tauri check, Clippy dan tests lulus, crate Win32 memiliki 50 tes, serta `git diff --check` lulus. Gate software D14 selesai. Smoke Windows medium-integrity untuk Explorer tray, grouping/order, promoted/overflow, activation/menu dan cleanup masih pending. **Commit:** `3c6f4e1`.

### 2026-12-14 — D15a — Shared per-app audio service (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/audio.rs`, `src-tauri/src/commands.rs`.
- **Implementasi:** Per-app audio session enumeration serta volume/mute kini memakai satu implementasi Win32 yang memindai seluruh active render endpoints. API legacy Slint disatukan dengan layanan tersebut; wrapper Tauri dibuat tipis sambil menjaga signature IPC, nama aplikasi dan perilaku error.
- **Verifikasi:** QA PASS; workspace/Tauri check, Clippy dan tests lulus. Satu assertion diagnostics existing gagal secara transient, lalu test terarah dan full rerun lulus. Smoke manual multi-device audio masih pending. **Commit:** `c78d2cd`.

### 2026-12-14 — D15b — Brightness writer Win32 service (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/Cargo.toml`, `crates/ethra-win32/src/brightness.rs`, `src-tauri/src/services.rs`.
- **Implementasi:** Writer brightness panel internal berbasis WMI dan monitor fisik DXVA2/DDC/CI dipindahkan ke Win32 service. Feature `Win32_System_Wmi` dibatasi pada crate Win32; adapter Tauri mempertahankan sender/worker lifecycle, coalescing latest-value, clamp 0–100 dan kontrak command/event, serta membersihkan handle monitor.
- **Verifikasi:** QA PASS; workspace/Tauri check, Clippy, tests dan `git diff --check` lulus. Tauri Clippy melaporkan 8 warning existing di luar scope. Smoke manual panel internal WMI dan monitor eksternal DXVA2/DDC/CI masih pending. **Commit:** `cf7f410`.

### 2026-12-14 — D16 — PrintWindow/GDI thumbnail service (`bloom-rust` + `bloom-qa`)
- **File:** `crates/ethra-win32/src/thumbnail.rs`, `crates/ethra-win32/src/lib.rs`, `src-tauri/src/utils.rs`.
- **Implementasi:** Capture HWND melalui PrintWindow/GDI dipindahkan ke service `ethra-win32::thumbnail`; utility Tauri menjadi delegator tipis. Tiga caller, cache/timestamp, dan kontrak data URI tetap sama. GDI handles dibersihkan dengan RAII; WIC HBITMAP/icon Base64 helpers tetap terpisah dan tidak masuk scope.
- **QA/debugging:** QA awal menemukan `GetDIBits` dipanggil saat bitmap masih selected ke DC. Perbaikan melepas bitmap sebelum `GetDIBits` dan menghancurkan DC sebelum bitmap; QA final PASS.
- **Verifikasi:** Workspace 4/58/50 tests dan Tauri 37 passed/1 ignored; workspace/Tauri check, Clippy dan tests lulus. Tauri Clippy memiliki 7 warning lama; `git diff --check` lulus. Smoke thumbnail Windows manual masih pending. **Commit:** `9dacfb1`.

### 2026-12-14 — D17 — Gate software backend Fase D (`bloom-explorer` + `bloom-qa`)
- **Urutan kerja:** 1) audit command terdaftar/yatim dan lifecycle cleanup console/Exit; 2) pastikan Ctrl-C/Break/Close menandai shutdown, menghentikan watchers dan menggunakan AppHandle untuk melepas AppBar sebelum restore taskbar; 3) pastikan RunEvent Exit menandai shutdown sebelum jalur cleanup; 4) jalankan check, Clippy, tests serta diff-check dan lakukan QA independen.
- **Implementasi:** `CONSOLE_APP_HANDLE` menyimpan AppHandle saat setup agar console-control handler dapat memanggil `release_appbars`; shutdown flag disetel pada console control dan RunEvent Exit. Annotation command yatim dihapus. Kontrak command terdaftar dan urutan cleanup yang ada tetap dipertahankan.
- **Verifikasi:** Independent Explorer dan QA PASS. Workspace/Tauri check, Clippy, tests dan `git diff --check` lulus; workspace 4/58/50 tests dan Tauri 37 passed/1 ignored. Ada 7 warning Tauri Clippy pre-existing. **Checkpoint kode:** `37f6b87` (`fix(slint-migration): [D17] close shutdown and IPC audit gaps`).
- **Manual smoke yang masih pending:** console Ctrl-C/Close, pemulihan taskbar/AppBar, tray medium-integrity, Dock Extras (drive/network/icons/recycle-bin/open/eject), audio multi-device, brightness WMI internal dan DXVA2/DDC/CI eksternal, thumbnail, Wi-Fi/Bluetooth fisik, serta Shelf/OLE/WebView2/live HWND.

## 4. File Final

### 2026-12-14 — Penyelesaian gate software Fase D

Semua software subfase C–D yang direncanakan di work doc ini telah melewati QA dan workspace/Tauri check, Clippy serta tests; D17 menutup audit software dengan checkpoint kode `37f6b87`. Ini belum menandakan penyelesaian validasi Windows end-to-end. Manual smoke console Ctrl-C/Close dan pemulihan taskbar/AppBar, tray medium-integrity, Dock Extras, audio multi-device, brightness internal/eksternal, thumbnail, Wi-Fi/Bluetooth, serta Shelf/OLE masih harus dilakukan sebelum semua gate Fase D ditutup.
