# #036 — Sambungan panel sistem Dock dan jam kalender

2026-12-21 · BUGFIX / UI_POLISH · FULL · [Log](docs/2026-12-21-036-dock-panel-morph.md)

Panel sistem memakai kotak dengan empat sudut bulat dan langsung tampil atau tersembunyi. Preview memakai dua kurva cekung 16 px di sisi Dock serta progres animasi. Beberapa ikon bergantung pada dukungan karakter font atau mengabaikan jenis perangkat.

1. Fase A — bloom-frontend menyesuaikan dock-quick-panel.slint dan dock.slint dengan kontur preview, ikon vektor, titik asal animasi dan tempat jam kalender. Periksa kompilasi Slint.
2. Fase B — bloom-rust menghubungkan quick_panel.rs dengan progres buka/tutup, perubahan tinggi tab, waktu lokal dan tipe perangkat. Uji interupsi morph dan penempatan DPI.
3. Fase C — bloom-qa memeriksa callback, build, Clippy, tes dan diff. Verifikasi tampilan dengan fixture. bloom-docs mencatat hasil dan checkpoint di modul dan log Dock.

Pertahankan lebar isi 320 px, ruang AppBar, worker perangkat, dan aksi notifikasi. Kontrak baru terbatas pada binding internal Slint. Buat checkpoint per fase setelah verifikasi.
