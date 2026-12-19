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
| A | Eksplorasi, kontrak dan rencana | Orchestrator + bloom-explorer | DONE | menunggu commit | Kontrak owner/mutex/marker; belum ada efek taskbar |
| B1 | AppBar Dock kiri RAII | bloom-rust | TODO | - | Geometry test; Notch tidak berubah |
| B2 | Taskbar lease, marker dan recovery | bloom-rust | TODO | - | Snapshot primer/sekunder dan restore verification |
| B3 | Dispatch watchdog sebelum renderer | bloom-rust | TODO | - | Child process terpisah dan marker PID guard |
| C | Integrasi Dock, mutex dan shutdown | bloom-rust | TODO | - | Fallback aman untuk mode/monitor unsupported |
| D | QA independen, smoke, docs | bloom-qa + bloom-docs | TODO | - | Close normal, force-kill, marker cleanup |

## 3. Log progres dan debugging

### 2026-12-19 Fase A — kontrak takeover dan recovery

- **Temuan:** Tauri memakai named mutex `BloomSingleInstance`, marker `taskbar_hidden.flag`, state/rect taskbar primer dan sekunder, serta process watchdog; Tauri akan restore marker saat startup. Dock Slint harus mengambil mutex sebelum memeriksa/memulihkan marker.
- **Keputusan:** hanya fixed/left pada konfigurasi monitor yang dapat dilayani aman; mode/posisi/monitor lain fallback ke taskbar native. Belum ada perubahan taskbar runtime.
- **File:** plan #029 dan work doc ini. QA caller audit dilakukan sebelum implementasi.
- **Verifikasi:** plan dan kontrak dieksplorasi; belum ada build/runtime change. **Checkpoint:** menunggu commit.

## 4. Ringkasan file final

- Diisi setelah QA PASS; disinkronkan dengan file yang berubah sejak base commit `445274e` dan perubahan worktree yang tetap berada di luar scope.
