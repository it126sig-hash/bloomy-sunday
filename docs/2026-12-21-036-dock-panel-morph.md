# #036 — Kontur dan morph panel sistem

2026-12-21 · Base commit `12206b6` · IN_PROGRESS · [Rencana](../bugfix_plan-036-dock-panel-morph.md)

1. A — Kontur panel, ikon dan tampilan jam.
2. B — Animasi host, data ikon dan jam.
3. C — QA, verifikasi tampilan dan dokumentasi.

Fase A menambahkan lengkungan 16 px, ruang bayangan, ikon vektor, pusat tombol rail dan binding jam. Cargo check ethra-app dan diff-check berkas UI lulus.

Fase A2 setelah `c141d3f` memperbaiki pemusatan otomatis Slint yang menghasilkan celah 9 px. Pada fixture WGPU, tepi kini di x=0 saat progres 60% dan 100%, dengan lebar badan akhir 320 px. Lima tab dan ikon dirender dengan data contoh.

Fase B setelah `b470a96` menghubungkan titik asal animasi, perubahan tinggi, waktu lokal dan jenis perangkat. Cargo check, Clippy dan 58 tes ethra-app lulus, termasuk pembalikan arah morph, pergantian ukuran dan klik pada margin transparan.
