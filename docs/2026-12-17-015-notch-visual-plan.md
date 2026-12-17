# Plan #015 — Desain dan morph Notch Slint

- **Tanggal Plan:** 2026-12-17
- **Urutan Plan:** `#015` (lanjutan setelah `#014` di `docs/work-log.md`)
- **Modul/Surface:** `notch` / Slint
- **Mode & Tier:** `UI_POLISH` / `FULL`
- **Path Work Doc:** `docs/2026-12-17-015-notch-visual.md`
- **Base Commit:** `db3c7a9`
- **Status Plan:** DISETUJUI MELALUI PERMINTAAN IMPLEMENTASI PENGGUNA

## 1. Tujuan dan Masalah

Notch saat ini muncul pada posisi default yang berada di tengah vertikal sampai pengguna menekan `+`. Tampilan idle masih menggunakan pill 720×68 dengan wordmark `BLOOM` dan semua label tab terlihat; paletnya tidak memakai `EthraTheme`. Pengguna memberi dua referensi: idle berupa pill kecil menempel ke tepi atas dengan waktu dan badge, expanded berupa panel hitam bergaya Alt+Tab dengan tab aktif berwarna magenta, tab lain ikon saja, serta konten Notifications.

## 2. Keputusan yang Disetujui Pengguna

1. Hilangkan wordmark `BLOOM`; idle menampilkan waktu/tanggal ringkas dan badge notifikasi.
2. Gunakan warna dan surface `EthraTheme` yang sama dengan Alt+Tab.
3. Tampilkan teks tab hanya pada tab aktif; tab lain memakai ikon.
4. Morph terjadi saat pointer masuk/keluar; click `+` tetap mempertahankan perilaku expanded yang ada.
5. Saat pertama diluncurkan, window langsung menempel ke tepi atas monitor yang dipilih.
6. Tidak menambah key `bloom-*`, IPC Tauri, atau event backend.

## 3. Blast Radius

- Rust: `crates/ethra-app/src/notch.rs::run`, callback expand/tab dan helper `position_notch_window`; tidak ada caller lintas crate untuk helper posisi.
- Slint: `ui/windows/notch.slint` menghubungkan properties/callback Notch dan panel terpilih; `ui/panels/notification_panel.slint` menyesuaikan surface konten notifikasi. `ui/theme/tokens.slint` dan `ui/panels/alttab.slint` menjadi referensi visual.
- Tidak ada perubahan IPC, `ShellEvent`, setting, window manifest, capability, dependensi, AppBar/taskbar lifecycle, atau file web React.

## 4. Inventory File

### Rust

- `crates/ethra-app/src/notch.rs` — posisi startup setelah event loop mulai, ukuran native saat hover/pin, serta anchoring top/bottom setelah resize.

### Slint UI

- `ui/windows/notch.slint` — ukuran idle/expanded, label aktif, ikon/tab, hover/pin, surface dan transisi morph.
- `ui/panels/notification_panel.slint` — surface, badge, tombol, dan baris notif agar serasi dengan referensi Alt+Tab.
- Referensi baca-saja: `ui/theme/tokens.slint`, `ui/panels/alttab.slint`.

## 5. Perubahan dan Kontrak Internal

- Tambah state hover pada Notch UI. Hover masuk mengubah ukuran native menjadi expanded dan hover keluar mengembalikannya ke ukuran idle kecuali user sedang mempertahankan panel dengan `+`.
- Gunakan `EthraTheme.surface-bg`, `surface-border`, `group-bg`, `group-bg-hover`, `item-selected-bg`, `item-selected-border`, dan text colors; durasi/easing mengikuti morph Alt+Tab.
- Ukuran target idle sekitar 200×40 px; expanded Notifications sekitar 460×220 px. Calendar tetap mendapat tinggi cukup untuk konten; panel lain memakai ukuran yang sesuai isi dan tetap berpusat horizontal pada monitor.
- Posisi startup dijadwalkan ulang di UI thread setelah Winit memproses show/event loop; ukuran yang berubah tetap menempel pada tepi monitor.

## 6. Fase Eksekusi

| Fase | Lingkup (1 tanggung jawab) | Agen | File | Exit Criteria | Checkpoint |
|---|---|---|---|---|---|
| A | Memastikan posisi native Notch diterapkan pada startup setelah Winit aktif | `bloom-rust` | `crates/ethra-app/src/notch.rs` | app check/test dan `git diff --check` lulus; posisi awal tidak bergantung pada klik | `fix(notch): [Fase A] posisikan saat event loop aktif` |
| B | Redesign idle/expanded, hover morph, tab aktif, badge dan warna Alt+Tab | `bloom-frontend` + `bloom-rust` koordinasi | `ui/windows/notch.slint`, `ui/panels/notification_panel.slint`, `crates/ethra-app/src/notch.rs` | Slint compile; app check/test/clippy dan `git diff --check` lulus; kontrak callback terhubung | `feat(notch): [Fase B] morph idle dan hover` |
| C | QA independen dan checklist visual manual | `bloom-qa` | read-only | crate/workspace gates PASS, callers 0 broken, checklist runtime ditulis | tidak commit kode |
| D | Work log, module docs, work doc finalisasi | `bloom-docs` | dokumen terpilih | docs sinkron; status tetap pending manual bila smoke belum dilakukan | `docs(notch): [Fase D] catat desain dan QA` |

## 7. Strategi QA

- Per fase Rust: `cargo check --locked -p ethra-app`, `cargo test --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, `git diff --check`.
- Slint UI: build di atas memastikan kompilasi Slint; audit callback dan state tanpa kontrak eksternal.
- QA independen: `cargo check/clippy/test --locked --workspace` dan caller audit pada simbol berubah.
- Manual Windows: startup langsung di tengah atas; posisi tetap saat hover morph; tab aktif berlabel saja; warna/surface dibandingkan dengan dua gambar; pointer keluar kembali ke idle; click `+` tetap mempertahankan expanded; Calendar dan Shelf tidak terpotong; top/bottom monitor dan shutdown AppBar tidak regresi.
- Tidak menghapus entry React atau mengklaim cutover selesai.
