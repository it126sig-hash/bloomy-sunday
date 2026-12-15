# #009 (2026-12-15) — Diagnosis Launch Overlay Slint

- **Urutan Plan:** `#009`
- **Tanggal Mulai:** `2026-12-15`
- **Base Commit:** `9442e42`
- **Modul / Surface:** `slint-migration`, `ethra-overlay`
- **Mode Tugas:** `REFACTOR` / `FULL`
- **Status Keseluruhan:** `COMPLETED` untuk diagnosis; gate prasyarat #003 tetap `PENDING_MANUAL`.
- **Plan:** [implementation_plan-009-overlay-launch-diagnosis.md](../implementation_plan-009-overlay-launch-diagnosis.md)

## 1. Tujuan & Batas

Menentukan apakah `ethra-overlay --perf-smoke` benar-benar gagal membuat window atau hanya tidak terdeteksi oleh inventaris CUA. Tidak mengubah settings pengguna, taskbar/AppBar, ataupun file task Notch #002.

## 2. Pelacak Fase

| Fase | Lingkup | Status | Checkpoint | Catatan |
|---|---|---|---|---|
| A | Audit jalur startup dan batas observasi sebelumnya | `DONE` | `-` | `show()` dan `run()` dipanggil; smoke auto-exit setelah 30 detik; setup native ditunda sampai event loop. |
| B | Reproduksi terisolasi dan inspeksi HWND/style | `DONE` | `-` | Proses hidup, window terlihat dan mempunyai HWND; CUA tidak memasukkannya ke daftar jendela. |
| C | Simpulkan blocker dan sinkronkan work log | `DONE` | menunggu commit docs | Hasil dicatat; smoke visual/interaksi serta domain native #003 masih menunggu. |

## 3. Log Progres & Debugging

### 2026-12-15 — Fase A — Audit startup

- **File:** `crates/ethra-overlay/src/main.rs`, `ui/windows/overlay.slint`, `crates/ethra-overlay/src/bridge/mod.rs`, `crates/ethra-win32/src/window.rs`.
- **Temuan awal:** `--perf-smoke` menjalankan `OverlayWindow::new()`, `show()`, lalu `ui.run()`; timer menutup loop setelah 30 detik. `apply_overlay_styles` menambahkan `WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST` dan setup mengaktifkan skip-taskbar. Ini dapat membuat overlay tidak masuk daftar window normal.
- **Hasil:** Kedua jalur startup di `crates/ethra-overlay/src/main.rs` membuat `OverlayWindow`, memanggil `show()` lalu menjalankan event loop. `--perf-smoke` membuka panel, tidak memasang hook, dan meminta event loop berhenti setelah 30 detik.

### 2026-12-15 — Fase B — Reproduksi launch dan inspeksi native

- **Launch:** `cargo run --locked -p ethra-overlay -- --perf-smoke` selesai dengan exit code `0`.
- **HWND:** Windows melaporkan PID `26588`, HWND `0x409F8`, title `ETHRA Overlay`, `Responding=True`; pada probe bertahap PID `25140` tidak punya `MainWindowHandle` pada 100/400 ms, lalu punya HWND terlihat pada 1/2 detik. Rect tercatat `48,0` sampai `1920,1200`.
- **Style setelah setup:** extended style `0x8040198` dan `0x80C01B8`; bit `WS_EX_TOOLWINDOW`, `WS_EX_NOACTIVATE`, dan `WS_EX_TOPMOST` aktif. CUA tetap tidak memasukkan window ini ke `listWindows()` saat proses hidup.
- **Kesimpulan:** Tidak ada bukti bahwa Overlay gagal membuat window. Temuan lama “HWND tidak ditemukan” adalah batas observasi CUA untuk window Overlay ini; kaitan langsung dengan style tool-window masuk akal, tetapi CUA tidak mengungkap alasan filter internalnya. Probe awal sebelum setup native stabil sempat membaca style parsial, lalu sampel 1/2 detik menunjukkan style yang diharapkan.
- **Batas:** Tidak ada screenshot yang membuktikan hasil visual, click-through/interaksi, DWM presentation, hooks, atau lifecycle runtime. Tidak ada kode produksi yang diubah.

### 2026-12-15 — Fase C — Dokumentasi dan keputusan gate

- **Keputusan:** Tutup diagnosis #009 dengan hasil `COMPLETED`; pertahankan #003 sebagai `PENDING_MANUAL`. Jangan mulai implementasi Notch #002 sebelum visual/interaksi Overlay, taskbar/AppBar, tray dan smoke domain native yang diwajibkan #003 diselesaikan.
- **Verifikasi dokumentasi:** `git diff --check` menunggu pemeriksaan akhir.

### 2026-12-15 — Klarifikasi observasi HWND Overlay (#009)

- `cargo run --locked -p ethra-overlay -- --perf-smoke` berakhir dengan exit code `0`. Probe proses Windows menemukan HWND berjudul `ETHRA Overlay`, `Responding=True`, dan window terlihat setelah setup native berjalan.
- Sampel pada detik 1 dan 2 menunjukkan `WS_EX_TOOLWINDOW`, `WS_EX_NOACTIVATE`, dan `WS_EX_TOPMOST` aktif. Jendela tetap tidak muncul pada `cua.listWindows()`; bukti ini mengoreksi interpretasi percobaan sebelumnya: CUA tidak menemukan HWND, tetapi OS memang membuatnya.
- Ini belum membuktikan tampilan visual atau interaksi Overlay. Smoke visual, click-through, hooks, taskbar/AppBar, tray, dan domain native tetap pending; status #003 tetap `PENDING_MANUAL` dan Notch #002 belum boleh dimulai.

## 4. Ringkasan File Final

- `implementation_plan-009-overlay-launch-diagnosis.md` — plan diagnosis #009.
- `docs/2026-12-15-009-overlay-launch-diagnosis.md` — bukti runtime dan batas verifikasi.
- `docs/2026-12-12-003-slint-prerequisites.md`, `docs/work-log.md`, dan `docs/modules/slint-migration/MODULE.md` — koreksi observasi HWND serta status gate.
