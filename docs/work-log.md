# Log Pekerjaan & Urutan Plan Bloom

> **Aturan Wajib Agen:**
> 1. Setiap plan pekerjaan baru (tier `LITE` maupun `FULL`) **wajib** memiliki **Tanggal (`YYYY-MM-DD`)** dan **Nomor Urut Plan (`#NNN`)** yang melanjutkan urutan terakhir pada tabel di bawah ini.
> 2. Setiap kali pekerjaan selesai (QA `PASS` atau dokumentasi/konfigurasi selesai), agen **wajib** menambahkan baris catatan di tabel **Daftar Pekerjaan Selesai** dan rincian **Apa Saja yang Dikerjakan** pada dokumen ini (selain work doc `docs/YYYY-MM-DD-NNN-<slug>.md` untuk tier FULL dan `docs/modules/<Modul>/MODULE.md`).

---

## Daftar Pekerjaan & Urutan Plan

| Urutan | Tanggal | Modul / Area | Mode / Tier | Judul Pekerjaan | Status | Work Doc / Referensi | Commit |
|---|---|---|---|---|---|---|---|
| `#001` | `2026-12-12` | `docs` / `orchestrator` | `CHORE` / `LITE` | Inventaris kode migrasi Slint, autorun `/bloom-orchestrator`, aturan wajib baca inventaris, log pekerjaan & tanggal+urutan plan | `COMPLETED` | [code-inventory.md](./code-inventory.md) | `docs(orchestrator)` |
| `#003` | `2026-12-12` | `slint-migration` | `REFACTOR` / `FULL` | Menuntaskan prasyarat Slint sebelum Notch | `IN_PROGRESS` | [work doc #003](./2026-12-12-003-slint-prerequisites.md) | `A1 1c543f7`, `A2 a8c5955`, `B1 a8b6bff/92bc6f9`, `B2a fa817ac`, `B2b 01b9224`, `B3 9c27f22`, `C1 24474d9`, `C2a 532db39`, `C2b1 586aa2a`, `C2b2a 678d0c9`, `C2b2b 57facf2`, `C2b2c 6465d1c`, `C3a 78296ae`, `C3b 3320249`, `C4 b053ab4`, `C5 ff1cff7`, `C6a d9d53be`, `C6b 8ef18ab`, `C7 0392936/8761be1`, `C8 2fcb364`, `D1 b867ace`, `D2 4edd5a1`, `D3 519721d`, `D4 56cf52a`, `D5 0829b67`, `D6a fba18d6`, `D6b 4f43cf3`, `D7 084a9ca`, `D8a 675dc8b`, `D8b ebcaead` |

---

## Rincian Pekerjaan yang Sudah Dikerjakan

### `#001` — `[2026-12-12]` Inventaris Kode Migrasi Slint & Pembaruan Aturan Master Orchestrator
- **Status:** `COMPLETED`
- **Apa saja yang dikerjakan:**
  1. Membuat dokumen inventaris kode lengkap [docs/code-inventory.md](./code-inventory.md) untuk mendukung migrasi di [docs/slint-migration-plan.md](./slint-migration-plan.md) (mencakup 16 file Rust backend + metrik coupling Tauri, 60 file frontend dipetakan ke 4 window Slint, 133 `#[tauri::command]`, 35+ event `app.emit`/`listen`, 87 key `bloom-*`, 115 ikon Lucide + 11 SF SVG, dependensi, scripts/CI, dan invariant kritis).
  2. Membuat buku catatan pekerjaan terpusat [docs/work-log.md](./work-log.md) sebagai indeks urutan plan (`#001`, `#002`, ...) dan log apa saja yang sudah dikerjakan.
  3. Mengaktifkan auto-run untuk `/bloom-orchestrator` dengan menambahkan YAML frontmatter `trigger: always_on` di `.agents/rules/bloom-orchestrator.md`.
  4. Memperbarui `.agents/rules/bloom-orchestrator.md`, `AGENTS.md`, `.agents/skills/bloom-orchestrator/SKILL.md`, `.agents/skills/bloom-orchestrator/references/templates.md`, serta prompt subagent `bloom-explorer` dan `bloom-docs` agar agen selalu:
     - membaca `docs/code-inventory.md` sebelum memulai eksplorasi/perencanaan/implementasi,
     - mencantumkan **Tanggal (`YYYY-MM-DD`)** dan **Nomor Urut Plan (`#NNN`)** pada setiap plan pekerjaan (FULL maupun LITE),
     - mencatat pekerjaan yang sudah dikerjakan dan rinciannya di `docs/work-log.md` (plus work doc & `MODULE.md`).

### `#003` — `[2026-12-12]` Prasyarat Slint Sebelum Notch — progres
- **Status:** `IN_PROGRESS`
- **Apa saja yang dikerjakan sampai checkpoint ini:**
  1. Fase A1 menyelaraskan arsitektur migrasi dan inventaris dengan crate `ethra-*`, host Tauri/sidecar, serta state aktual; commit `1c543f7`.
  2. Fase A2 menambahkan host Slint `ethra-app` ke workspace; commit `a8c5955`.
  3. Fase B1 membuktikan dua window, alpha, click-through, dan jalur renderer; commit `a8b6bff` dan catatan lockfile `92bc6f9`.
  4. Fase B2a1 menambahkan DWM Mica ke host Slint; verifikasi manual backdrop dan quality gate lulus; checkpoint `fa817ac`.
  5. Fase B2a2 menambahkan fallback native caption drag setelah `WindowMoveArea` tidak menggeser jendela di PoC; verifikasi perpindahan dan interaktivitas tombol lulus; checkpoint `fa817ac`.
  6. Fase B2b menambahkan tray icon dengan menu `Show Controls` dan `Quit PoC`, memindahkan callback menu ke event loop Slint, dan menjaga handle tray tetap hidup. Diagnosis 2026-12-13 menemukan proses sandbox berjalan pada `Low Mandatory Level`, sehingga registrasi tray gagal dengan `Access is denied (os error 5)`; pemeriksaan sekarang mendeteksi kegagalan dan mencoba membangun ulang icon sekali. Run medium-integrity mencatat `Tray icon registration verified`; QA statis lulus dan user mengonfirmasi ikon serta kedua aksi menu berhasil. **Checkpoint:** `01b9224`.
  7. Fase B3 mengaktifkan embed resource untuk software renderer, menampilkan sample RGBA 32×24 melalui `SharedPixelBuffer` dengan alpha per pixel, dan memakai font variable Syne berlisensi OFL pada PoC. Build, Clippy, 4 unit test dan pemeriksaan visual font/sample lulus. **Checkpoint:** `9c27f22`.
  8. Fase C1 menambahkan raw-map settings store di `ethra-core` yang menjaga key `bloom-*` tak dikenal, menyimpan nilai sebagai string, mendukung BOM/file hilang, menolak overwrite file rusak, dan menguji update antar-thread. QA dan seluruh gate workspace lulus. Mutex masih process-local. **Checkpoint:** `24474d9`.
  9. Fase C2a menambahkan `ShellEvent` bertipe untuk sepuluh event inti, DTO payload, `EventSink`, serta kontrak `WindowController`; QA dan seluruh gate workspace lulus (14 tes). Event lain dan adapter host belum dikerjakan; adapter harus mengirim payload inner variant agar kompatibel dengan listener lama. **Checkpoint:** `532db39`.
  10. Fase C2b1 menambahkan 13 event interaksi dengan nama kompatibel dan payload raw; `ShellEvent` tidak lagi serializable sebagai envelope. QA memeriksa emitter Tauri, bentuk JSON, dan workspace gate (16 tes) PASS. Event domain kompleks dan adapter runtime masih menunggu. **Checkpoint:** `586aa2a`.
  11. Fase C2b2a menambahkan payload typed untuk 5 event Alt+Tab dan 3 event Shelf. QA cocokkan bentuk JSON files/text, posisi Shelf, dan enum Alt+Tab dengan listener lama; gate workspace (18 tes) PASS. Event Bluetooth/notifications/updater dan adapter runtime belum ada. **Checkpoint:** `678d0c9`.
  12. Fase C2b2b menambahkan payload typed untuk enam event Bluetooth, notifikasi Windows dan updater. QA independen mencocokkan emitter Tauri dan listener TypeScript; `cargo check`, Clippy, test workspace (21 tes) dan diff-check PASS. `ShellEvent` kini memodelkan 37 event; `splash-done`, `weather-refresh`, `dock-win-number` dan adapter runtime masih tersisa. **Checkpoint:** `57facf2`.
  13. Fase C2b2c menambahkan tiga event terakhir: splash (null), shortcut dock (index numerik), dan refresh cuaca (koordinat atau `true`). QA emitter/listener dan semua gate workspace PASS (23 tes); katalog sekarang mencakup 40 event, sedangkan adapter production ke Slint masih belum ada. **Checkpoint:** `6465d1c`.
  14. Fase C3a menambahkan `SlintEventSink` yang menjadwalkan pasangan nama/payload raw ke callback di event loop; QA check, Clippy, test workspace (23 tes) dan diff-check PASS. Callback PoC hanya logging; producer dan handler fitur belum diintegrasikan. **Checkpoint:** `78296ae`.
  15. Fase C3b mengimplementasikan WindowController native Win32, mendaftarkan HWND controls/overlay, dan membersihkan registrasi setelah loop normal. QA check/Clippy/test workspace (26 tes) dan diff-check PASS. Batas teardown/reuse HWND dan DPI-awareness dicatat di work doc; callback event masih belum terhubung ke producer fitur. **Checkpoint:** `3320249`.
  16. Fase D1 memindahkan `MediaSessionItem` menjadi DTO kanonis `ethra-core`, menjaga re-export pada path Events dan Tauri, serta menambahkan dependency/lock entry. QA serialization shape dan semua gate workspace (27 tes), Tauri check locked, diff-check PASS. **Checkpoint:** `b867ace`.
  17. Fase D2 memindahkan logger ber-rotasi ke `ethra-core`, dengan wrapper Tauri yang mempertahankan path, panic hook, versi Bloom, dan API callers. QA workspace (30 tes), Tauri check locked, dan diff-check PASS. **Checkpoint:** `4edd5a1`.
  18. Fase D3 menyatukan `AudioSessionInfo` pada tipe core yang sudah dipakai mixer Win32/Overlay; re-export menjaga caller Tauri dan tes JSON shape. QA seluruh gate workspace (31 tes), Tauri check locked, dan diff-check PASS. **Checkpoint:** `519721d`.
  19. Fase D4 menyatukan `WifiStatus` ke core, menjaga fields dan null `Option`, dengan caller Tauri via re-export. QA semua gate workspace (32 tes), Tauri check locked, dan diff-check PASS. **Checkpoint:** `56cf52a`.
  20. Fase D5 menjadikan `ethra_core::types::ScreenRect` tipe kanonis untuk geometri Tauri `IntRect`; re-export mempertahankan import lama, dan tes JSON/round-trip serta QA seluruh gate lulus (33 tes). **Checkpoint:** `0829b67`.
  21. Fase C4 menambahkan OS file lock bersama untuk raw-map core dan jalur Tauri; Tauri settings dipindah ke path kanonis dengan migrasi sekali jalan yang menyimpan file legacy. Uji subprocess mempertahankan disjoint-key updates; QA workspace 38 tes dan Tauri 55 tes PASS (1 ignored). **Checkpoint:** `b053ab4`.
  22. Fase C5 mengganti logger PoC dengan router handler yang dapat didaftarkan; fallback event tak terdaftar tetap log. Tes backend Slint headless membuktikan callback berjalan di thread event loop, tes enqueue error dan kontrak 40 event lulus; QA workspace 42 tes, Tauri check locked, dan diff-check PASS. **Checkpoint:** `ff1cff7`.
  23. Fase C6a mengarahkan producer Alt+Tab keyboard dan edge ke satu `EventSink`, dengan konversi typed event dua arah dan dispatcher UI tetap tunggal. QA memverifikasi lima nama/payload, lifetime sink, error handling, serta workspace gates (43 tes) PASS. **Checkpoint:** `d9d53be`.
  24. Fase C6b mengarahkan mouse hook ke sink yang sama dan menambahkan owner thread handle; queue-ready handshake mencegah race, `WM_QUIT` menghentikan loop, HHOOK dilepas di worker, dan Overlay menunggu join setelah `ui.run()`. QA workspace 43 tes PASS; jalur stop/unhook belum smoke-tested di desktop Windows. **Checkpoint:** `8ef18ab`.
  25. Fase C7 menambahkan guard registrasi HWND reverse-order dan memindahkan lookup ke event loop aktif setelah smoke menemukan HWND belum siap saat `show()` kembali. Retry terbatas berhasil mendaftarkan dua window; controlled loop quit mencatat cleanup dua registrasi dan keluar 0. Tes dua HWND dan QA akhir 44 tes PASS. **Checkpoint:** `0392936`, remediation `8761be1`.
  26. Fase C8 menutup Fase C setelah QA independen workspace/Tauri, kontrak 40 event, settings, producer, hook dan controller lulus; smoke Winit mengonfirmasi registrasi/cleanup. Fase C ditandai `DONE`; Fase D tetap berjalan. **Checkpoint:** docs `2fcb364`.
  27. Fase D6a memindahkan AppInfo dan VirtualDesktopInfo ke core dengan re-export Tauri; test serde menjaga shape, omission/null dan round-trip. QA workspace 46 tes dan Tauri check PASS. **Checkpoint:** `fba18d6`.
  28. Fase D6b memindahkan brightness/volume/timestamp ke `DisplayControlState`; singleton `Arc` dimiliki Tauri dan dipakai bersama oleh commands dan workers. QA workspace check/Clippy/tests (49), Tauri check, dan diff-check PASS. **Checkpoint:** `4f43cf3`.
  29. Fase D7 memindahkan DTO/persistence model dan policy updater murni ke `ethra-core`, menjaga re-export command serta plugin/IO/event Tauri. QA memverifikasi JSON legacy, parser UTC, boundary umur/retry, dan seluruh gate workspace/Tauri (55 tes). **Checkpoint:** `084a9ca`.
  30. Fase D8a memusatkan IO dokumen JSON generik pada core tanpa mengubah RawSettings string-map atau wrapper/path/cache Tauri; urutan mutex→OS lock dipertahankan. QA memverifikasi nilai nested/key asing, BOM, file malformed, atomic replace/cleanup dan seluruh gate workspace/Tauri (59 tes). **Checkpoint:** `675dc8b`.
  31. Fase D8b mengaudit dan mempertahankan monitor/work-area serta icon raw-RGBA yang telah berada di `ethra-win32`, lalu mengekstrak konversi DPI 96-baseline menjadi helper murni. WIC Base64 Tauri tetap untuk kontrak caller lama dan ditandai untuk D16. QA workspace 60 tes, Tauri check, dan diff-check PASS. **Checkpoint:** `ebcaead`.
  32. Fase D9a mengganti DTO notifikasi lokal dengan re-export `WindowsNotificationPayload` dari core; path lama dan delapan field JSON/payload event dipertahankan serta diuji. QA independen workspace check/Clippy/test (60 tes), Tauri check locked, rustfmt target, dan diff-check PASS. **Checkpoint:** `1d3d0fc`.
  33. Fase D9b1 menutup lifecycle listener notifikasi pada command helper, tray Quit/Restart, console-control, updater install, dan RunEvent Exit. Token dilepas di luar mutex; Condvar membuat stop serentak menunggu penyelesaian unregister dan start diblokir setelah shutdown. QA independen PASS; workspace check/Clippy/test (60), Tauri check/test, dan diff-check PASS. **Checkpoint:** `7c62bcc`.
  34. Fase D9b2 menambahkan `WindowsNotificationService` murni Tauri di `ethra-win32`, feature WinRT workspace, payload typed `EventSink`, serta API permission/list/clear/remove/open dan listener. Parsing, fallback, skip error record, urutan newest-first, validasi ID dan event best-effort diuji. QA PASS; workspace 66 tes, Tauri 54 tes lulus/1 ignored, rustfmt dan diff-check PASS. **Checkpoint:** `60f1412`.
  35. Fase D9b3 mengganti implementasi Tauri duplikat dengan adapter ke singleton `WindowsNotificationService`; EventSink meneruskan nama/payload raw dan setup menginisialisasi sebelum command aktif. Prompt izin tetap main-thread dan semua shutdown path menghentikan owner listener yang sama. QA PASS; workspace 66 tes, Tauri 51 tes lulus/1 ignored, check/Clippy/rustfmt/diff-check PASS. **Checkpoint:** `051bb79`.
