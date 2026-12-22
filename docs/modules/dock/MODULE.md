# Modul Dock

Pada installer Ethra (#040), Dock memakai style tool window tanpa flag app window. Pemeriksaan posisi mendeteksi dan memperbaiki perubahan style tanpa mengambil fokus.

## Status

Dock Slint mandiri tersedia melalui `ethra-app --dock` sebagai rail vertikal di tepi kiri. Untuk satu monitor dan setelan `bloom-dock-enabled=true`, `bloom-dock-mode=fixed`, `bloom-dock-position=left`, `bloom-dock-display=primary`, Dock mengambil alih taskbar native dan menghitung sisa ruang untuk AppBar setelah takeover. Taskbar memiliki marker kompatibel Tauri, restore saat close normal, dan child watchdog untuk force-kill; smoke Windows mengonfirmasi taskbar serta bounds awal kembali. Mode smart/peek, edge lain, dan multi-monitor mempertahankan taskbar native. Shell menampilkan pin dari `%APPDATA%/com.sehaz.bloom/pinned_apps.json` dan window aktif native; klik dapat fokus atau meluncurkan aplikasi, serta pin/unpin tersimpan dengan format Tauri. Hover pada aplikasi berjalan membuka panel thumbnail di kanan rail. Klik kartu memilih satu HWND dari grup aplikasi. Parity klik kedua untuk minimize/siklus multi-window, dan extras masih tersisa.

Slider `bloom-dock-width` mengubah lebar Dock 40–64 px logis (awal 48) tanpa restart. Ikon, area klik, dan area kerja Windows mengikuti lebar aktual. Pada desktop uji, bingkai jendela yang baru dimaksimalkan menempel ke Dock di x=40. Saat Dock menyusut dari 64 ke 40 px, jendela uji yang sudah maximized bertahan di x=48 sampai dimaksimalkan ulang.

Taskbar takeover memiliki satu mode aman awal. Sebelum konfigurasi didukung, jalankan Dock dengan taskbar native tetap terlihat; perluasan smart/peek, edge lain, dan multi-monitor memerlukan visibility policy serta owner AppBar per display.

## Preview jendela Dock Slint

- `ui/windows/dock.slint` mengirim identitas aplikasi dan posisi ikon. `ui/windows/app.slint` mengekspor panel dari `ui/windows/dock-preview.slint` yang menampilkan daftar bergulir dengan judul dan ikon cadangan.
- `crates/ethra-app/src/dock.rs` memasok grup HWND dan worker. `crates/ethra-win32/src/thumbnail.rs` menyediakan piksel RGBA tanpa mengubah API PNG. Hasil permintaan lama diabaikan.
- `crates/ethra-app/src/dock/preview.rs` mengatur jeda buka 100 ms, toleransi keluar 180 ms, animasi tutup 220 ms dan target klik. Panel memakai window tersendiri yang menempel di sisi kanan Dock. Dua lengkungan cekung menyatukan panel dengan Dock saat panel mengembang dari ikon dan menyusut kembali. Untuk menjaga fokus, `main.rs` memakai `with_active(false)` khusus `--dock` dan controller menerapkan ulang style setelah panel muncul.
- Callback internal Slint tidak mengubah IPC, event Tauri, key `bloom-*`, lease atau watchdog.
- Timer Rust mengirim progres morph dan meminta redraw. Judul dan kartu memakai ukuran panel akhir di luar clip dan muncul saat progres mencapai 1.

## Panel sistem Dock Slint

- Jam pada rail menampilkan tanggal lokal `DD/MM` dan membuka kalender. Kalender menyorot hari ini serta mendukung navigasi bulan. Lonceng memanggil Notification Center Windows melalui `Win+N`.
- `ui/windows/dock-quick-panel.slint` menampilkan tab Wi-Fi, Bluetooth, baterai, Control Center, dan kalender dengan jam lokal. `ui/windows/dock-quick-icons.slint` menyediakan ikon vektor, termasuk ikon menurut jenis perangkat. `crates/ethra-app/src/dock/quick_panel.rs` menempelkan panel ke sisi Dock, menyesuaikan DPI serta batas monitor, dan menutup preview jendela saat panel sistem dibuka.
- Badan panel selebar 320 px menyatu dengan sisi Dock melalui dua lengkungan 16 px. Animasi buka dan tutup mengikuti pusat tombol rail dan perubahan tinggi tab. Area bayangan di luar bentuk panel bisa memicu penutupan.
- `crates/ethra-win32/src/dock_quick_system.rs` membaca status radio, baterai, volume, serta brightness di worker latar. `power_plans.rs` memakai API Windows untuk power plan. Penyiapan Wi-Fi baru dan pairing Bluetooth memakai Windows Settings.
- Panah rail membuka System Tray pada tab 5 dengan grid lima kolom dan kontur serta animasi panel sistem. `crates/ethra-app/src/dock/quick_panel/tray.rs` mengelola worker ikon native. Aktivasi dan menu memakai UI Automation tanpa mengubah style Explorer atau menyuntikkan klik.
- Saat keluar, Dock memulihkan AppBar dan taskbar sebelum menunggu worker berhenti. Callback Slint memakai kontrak internal tanpa IPC, event Tauri, atau pengaturan Bloom baru.

## Interaksi dock dan panel sejak #043

- Titik menunjukkan aplikasi berjalan dan garis aksen menunjukkan fokus. Daftar bergulir dengan scrollbar tersembunyi. Seret ikon dalam grup pin untuk menyimpan urutan. Grup aplikasi berjalan menyimpan urutan selama sesi. Klik kanan ikon untuk membuka ulang aplikasi, menutup jendela tertentu atau mengubah pin. Profil Chrome dan PWA memiliki identitas ikon tersendiri.
- Klik kanan area kosong atau pemisah untuk Task Manager, Settings Ethra atau Quit Ethra. `dock/menu.rs` dan `launcher.rs` meneruskan permintaan keluar ke jalur cleanup. `ShellVisibilityGuard` memeriksa kondisi minimisasi dan posisi topmost tanpa mengambil fokus. Saat menguji Win+D berulang, periksa juga perilaku sembunyi otomatis.
- Wi-Fi dan Bluetooth memakai baris yang dapat diperluas. `DeviceAction` memeriksa ulang status sebelum mengubah koneksi. Forget memerlukan konfirmasi. Baterai menampilkan status daya dan persentase bila tersedia.
- `LevelInput` menggabungkan perubahan selama 65 ms dan menahan pembaruan berkala selama 450 ms setelah pengiriman. Periksa dukungan perangkat jika kontrol menampilkan Unavailable. Kalender memakai `dock/quick_panel/holidays.rs` dengan data [2026](https://setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2026) dan [2027](https://setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027). Tambahkan data tahun berikutnya setelah SKB terbit.

## Perilaku sejak #046

- `dock-menu.slint` dan `dock/menu.rs` menangani menu Ethra dan navigasi keyboard. Close nonaktif tanpa jendela, langsung menutup satu target atau menawarkan pilihan untuk beberapa target. Nama aplikasi fokus berada di tengah dock. Tekanan ikon berlangsung 85 ms dan pantulan peluncuran 4 px.
- `tray.rs` mencari elemen UI Automation langsung sebelum membuka overflow dan memindahkan menu tanpa mengambil fokus. Saat Explorer pertama kali membuat overflow, panel masih bisa terlihat sejenak.
- `dock/quick_panel/tray.rs` mencoba memulihkan pin executable non-browser yang cocok dengan satu ID tray. Klik berulang digabung selama permintaan berlangsung. Beberapa aplikasi memerlukan menu asli jika aksi bawaan tidak membuka jendela. Run app again tetap meluncurkan ulang. IPC dan pengaturan tidak berubah.

## Systray sejak #047

Klik kiri tombol membuka tray Ethra. Klik kanan tombol membuka panel ikon tersembunyi Windows. Klik kanan ikon di tray Ethra tetap membuka menu aplikasi. Ikon 16 px dan huruf pengganti 14 px berada di area klik 48 px. Worker menjaga mode COM MTA sejak sebelum refresh pertama hingga berhenti. Saat panel Windows ditutup, Ethra memulihkan keadaan shell.

## Change Log

- [2026-12-22] [BUGFIX + FEATURE + UI_POLISH] [#047](../../2026-12-22-047-systray.md) COM, ikon dan akses tray Windows (`178a8c7` sampai `ae804fb`).

- [2026-12-22] [BUGFIX + FEATURE + UI_POLISH] #046 Avatar, menu, animasi, fokus dan tray (`3265e00` sampai `76739d0`).

- [2026-12-21] [FEATURE + BUGFIX + UI_POLISH] [#043](../../2026-12-21-043-dock.md) · Win+D, menu, ikon, panel dan seret ikon. Checkpoint `1f4338d` hingga `3514883`. QA otomatis lulus, uji langsung belum dilakukan.

- 2026-12-21 — [#041](../../work-log.md) menghapus tombol `×` hover-only dari rail Dock. Callback native `close-requested` tetap tersedia agar penutupan window OS tetap bekerja.

- 2026-12-21 — [#037](../../2026-12-21-037-dock-system-tray.md) menghubungkan panah rail dengan grid System Tray lima kolom pada tab 5 dan menunda `Win+N` dari callback lonceng dengan jeda minimum 450 ms antarpemanggilan. Fixture WGPU merender 22 entri contoh dan enumerasi baca-saja memperoleh 22 ikon Windows. Aktivasi, menu, dan lonceng belum diuji langsung. Crash yang dilaporkan belum berhasil direproduksi.

- 2026-12-21 — [#036](../../2026-12-21-036-dock-panel-morph.md) menambahkan kontur, animasi panel, ikon vektor, dan jam kalender (`c141d3f`, `b470a96`, `a846901`). Fixture WGPU merender lima tab dengan data contoh dan memverifikasi sambungan hingga x=0 pada progres 60% dan 100%. QA independen lulus. Klik langsung dan perangkat nyata belum diuji.

- 2026-12-21 — #034 mengganti teks badge pin dengan garis plus untuk pin dan minus untuk unpin di `dock.slint`. Simbol berada di tengah dan aksi klik tetap terhubung. Cargo check dan QA independen lulus.

- 2026-12-17 — Audit kesiapan Dock dan catat blocker: keputusan no-hybrid belum tercermin konsisten pada strategi/urutan roadmap; Dock Slint belum memiliki bridge/window; gerbang smoke migrasi sebelumnya masih pending.
- 2026-12-19 — #028 membangun `DockWindow`/`--dock`, identitas dan grouping window di core, enumerator HWND/AUMID di Win32, refresh live-data/ikon, fokus/launch dasar, serta simpan pin atomik. Check/Clippy/test workspace PASS; taskbar takeover tetap belum dilakukan.
- 2026-12-19 — #028 Fase F mengubah strip awal horizontal menjadi rail vertikal penuh monitor di tepi kiri; smoke Windows menampilkan orientasi dan posisi sesuai acuan. Taskbar tetap terlihat.
- 2026-12-19 — #029 menambahkan AppBar ABE_LEFT, mutex `BloomSingleInstance`, taskbar lease dan marker Tauri-compatible, watchdog sebelum renderer, recovery normal/force-kill, serta fallback untuk mode/edge/display/monitor yang belum didukung. Check/Clippy/test PASS; smoke Windows fixed-left pada APPDATA sementara mengonfirmasi normal close dan force-kill memulihkan taskbar visible ke bounds awal. Mode smart/peek dan multi-monitor tetap fallback.
- 2026-12-19 — #030 memperbaiki posisi tepi kiri Dock (`apply_overlay_styles`, `set_position` awal, retry `SetWindowPos` + verifikasi `GetWindowRect`, log offset `ABM_QUERYPOS`) dan mendesain ulang `ui/windows/dock.slint` menjadi tampilan kapsul vertikal sesuai referensi Bloom (logo Start 4-pane, kapsul aplikasi, indikator kiri accent, divider pinned/running, label vertikal Desktop, kapsul system, jam vertikal `GetLocalTime`, bell, tombol close hover-only). QA workspace PASS (205/205 tes); smoke visual Windows pending.
- 2026-12-21 — [#032](../../2026-12-21-032-dock-edge-morph.md) memperbaiki posisi tepi kiri, menambah slider lebar dan morph thumbnail, serta memulihkan taskbar jika penempatan gagal. QA PASS.
- 2026-12-21 — [#033](../../2026-12-21-033-dock-workarea-preview.md) menyinkronkan batas area kerja dan memulihkannya lewat lease atau watchdog. Kartu dirender di luar clip morph. QA statis dan fixture WGPU lulus. Batasan resize jendela yang sudah maximized tercatat di log.
- 2026-12-21 — [FEATURE] [#031](../../2026-12-20-031-dock-hover-thumbnails.md) menambahkan preview per HWND, memperbaiki posisi header dan menjaga fokus saat hover (`f13b658`, `e57f6e9`, `f8eefd0`, `a7853cb`). QA dan simulasi Windows PASS. AppBar produksi, aktivasi nyata, hover cepat dan variasi DPI masih perlu diuji.

- 2026-12-21 — [#038](../../work-log.md) menyambungkan klik logo Windows pada rail ke Start menu lewat callback Dock dan pasangan tombol Win di helper Win32. Build dan QA statis lulus; uji runtime Windows pending.
