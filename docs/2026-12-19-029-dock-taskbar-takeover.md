# #029 (2026-12-19) — Log Progres & Debugging: Dock AppBar dan taskbar takeover

- **Urutan plan:** `#029`
- **Tanggal mulai:** `2026-12-19`
- **Base commit:** `445274e`
- **Modul / surface terkait:** `dock` / `ethra-win32` / `ethra-app`
- **Mode tugas:** `FEATURE` / `FULL`
- **Status keseluruhan:** `IN_PROGRESS`
- **Plan:** [implementation_plan-029-dock-taskbar-takeover.md](../implementation_plan-029-dock-taskbar-takeover.md)

## 1. Tujuan dan keputusan

1. Lanjutkan Dock Slint mandiri dari rail kiri ke AppBar serta taskbar takeover yang aman.
2. Ambil hanya konfigurasi `fixed` + `left` + primary/satu monitor pada tahap awal; konfigurasi lain mempertahankan taskbar.
3. Jaga interoperabilitas marker Tauri dan mutual exclusion `BloomSingleInstance`.
4. Taskbar hanya disembunyikan jika AppBar, marker, dan watchdog sudah siap; restore gagal harus mempertahankan marker agar watchdog bisa mencoba lagi.

## 2. Pelacak progres per fase

| Fase | Lingkup | Agen | Status | Checkpoint commit | Catatan |
|---|---|---|---|---|---|
| A | Eksplorasi, kontrak dan rencana | Orchestrator + bloom-explorer | DONE | `e87fa41` | Kontrak owner/mutex/marker; belum ada efek taskbar |
| B1 | AppBar Dock kiri RAII | bloom-rust | DONE | `95fb3cf` | Geometry test; Notch tidak berubah |
| B2 | Taskbar lease, marker dan recovery | bloom-rust | DONE | `c46ce85` | Snapshot primer/sekunder, watchdog child, marker kompatibel Tauri, stale recovery, dan restore verification |
| B3 | Dispatch watchdog sebelum renderer | bloom-rust | TODO | - | Child process terpisah dan marker PID guard |
| C | Integrasi Dock, mutex dan shutdown | bloom-rust | TODO | - | Fallback aman untuk mode/monitor unsupported |
| D | QA independen, smoke, docs | bloom-qa + bloom-docs | TODO | - | Close normal, force-kill, marker cleanup |

## 3. Log progres dan debugging

### 2026-12-19 Fase A — kontrak takeover dan recovery

- **Temuan:** Tauri memakai named mutex `BloomSingleInstance`, marker `taskbar_hidden.flag`, state/rect taskbar primer dan sekunder, serta process watchdog; Tauri akan restore marker saat startup. Dock Slint harus mengambil mutex sebelum memeriksa/memulihkan marker.
- **Keputusan:** hanya fixed/left pada konfigurasi monitor yang dapat dilayani aman; mode/posisi/monitor lain fallback ke taskbar native. Belum ada perubahan taskbar runtime.
- **File:** plan #029 dan work doc ini. QA caller audit dilakukan sebelum implementasi.
- **Verifikasi:** plan dan kontrak dieksplorasi; belum ada build/runtime change. **Checkpoint:** menunggu commit.

### 2026-12-19 Fase B1 — AppBar Dock kiri

- **File:** `crates/ethra-win32/src/appbar.rs`.
- **Hasil:** tambah `DockAppBar` RAII untuk ABE_LEFT, reservasi lebar, bounds hasil pemosisian, validasi input, dan unregister saat drop; `NotchAppBar` tetap tidak berubah.
- **Verifikasi:** `cargo check --locked -p ethra-win32`, Clippy all-targets, `cargo test --locked -p ethra-win32` (77/77), dan `git diff --check` PASS. Satu warning lama di `audio.rs:143`. **Checkpoint:** `95fb3cf`.

### 2026-12-19 Fase B2 — taskbar lease dan recovery state

- **File:** `crates/ethra-win32/src/taskbar.rs`, ekspor `crates/ethra-win32/src/lib.rs`.
- **Hasil:** tambah snapshot posisi dan state AppBar primary/secondary, marker atomik kompatibel dengan format Tauri, lease RAII, stale marker recovery, watchdog child dengan PID guard, hide/restore verification, dan tes parser/rect.
- **Pengaman:** API ini belum dipanggil host saat fase ini; taskbar tidak disembunyikan saat implementasi maupun tes unit.
- **Verifikasi:** `cargo check --locked -p ethra-app` PASS untuk integrasi yang sedang berlangsung; `cargo clippy --locked -p ethra-win32 --all-targets`, `cargo test --locked -p ethra-win32` (81/81), dan `git diff --check` PASS. Satu warning Clippy lama di `audio.rs:143`. **Checkpoint:** `c46ce85`.

## 4. Ringkasan file final

- Diisi setelah QA PASS; disinkronkan dengan file yang berubah sejak base commit `445274e` dan perubahan worktree yang tetap berada di luar scope.
