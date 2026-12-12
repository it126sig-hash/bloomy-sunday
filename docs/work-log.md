# Log Pekerjaan & Urutan Plan Bloom

> **Aturan Wajib Agen:**
> 1. Setiap plan pekerjaan baru (tier `LITE` maupun `FULL`) **wajib** memiliki **Tanggal (`YYYY-MM-DD`)** dan **Nomor Urut Plan (`#NNN`)** yang melanjutkan urutan terakhir pada tabel di bawah ini.
> 2. Setiap kali pekerjaan selesai (QA `PASS` atau dokumentasi/konfigurasi selesai), agen **wajib** menambahkan baris catatan di tabel **Daftar Pekerjaan Selesai** dan rincian **Apa Saja yang Dikerjakan** pada dokumen ini (selain work doc `docs/YYYY-MM-DD-NNN-<slug>.md` untuk tier FULL dan `docs/modules/<Modul>/MODULE.md`).

---

## Daftar Pekerjaan & Urutan Plan

| Urutan | Tanggal | Modul / Area | Mode / Tier | Judul Pekerjaan | Status | Work Doc / Referensi | Commit |
|---|---|---|---|---|---|---|---|
| `#001` | `2026-12-12` | `docs` / `orchestrator` | `CHORE` / `LITE` | Inventaris kode migrasi Slint, autorun `/bloom-orchestrator`, aturan wajib baca inventaris, log pekerjaan & tanggal+urutan plan | `COMPLETED` | [code-inventory.md](./code-inventory.md) | `docs(orchestrator)` |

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
