# Panduan Agent: Morph Animation (Notch ↔ Panel & Hover Popover) di React

Dokumen ini untuk AI agent yang mengimplementasikan dua animasi morph di aplikasi React. Referensi visualnya adalah mockup `camellia-notch-morph.html` (vanilla JS + Tailwind). Tugasmu adalah memindahkannya ke React **tanpa mengubah perilaku visual**.

---

## 0. Ringkasan (baca ini dulu)

Ada dua pola:

| Pola | Perilaku | Teknik utama |
|---|---|---|
| **A. NotchPanel** | Notch kecil di tengah atas layar berubah bentuk menjadi panel dashboard penuh, dan sebaliknya. | Satu elemen. `width` + `border-radius` + `--ear` lewat CSS transition. Tinggi lewat `grid-template-rows: 30px 0fr ↔ 0px 1fr`. |
| **B. AppHoverPopover** | Popover jendela-aplikasi tumbuh dari tepi sidebar, tepat di tengah ikon yang di-hover, lalu menyusut kembali ke sana. | CSS transition untuk lebar/ear/opacity. `top` dan perubahan tinggi antar-ikon lewat Web Animations API (FLIP) di `useLayoutEffect`. |

Aturan yang tidak boleh dilanggar:

1. **Satu elemen, bukan dua.** Jangan membuat tombol notch dan panel sebagai dua komponen yang di-crossfade. Itu bukan morph.
2. **Jangan meng-animate `height` ke/dari `auto`.** Pakai trik `grid-template-rows` (Pola A) atau FLIP dengan ukuran terukur (Pola B).
3. **Kunci lebar konten dan potong dengan `overflow: hidden`.** Kalau tidak, konten reflow dan teks patah-patah selama animasi.
4. **Telinga lengkung (ear) harus berada di luar elemen yang di-clip**, dan ukurannya dianimasikan lewat `@property`.
5. **Jangan unmount saat menutup.** Komponen harus tetap ter-mount supaya animasi keluar bisa berjalan. Jangan kosongkan data konten saat menutup.
6. Hormati `prefers-reduced-motion`.

---

## 1. Hasil yang harus terlihat (acuan verifikasi)

### Pola A: NotchPanel

- **Collapsed:** pil 176 × 30 px menempel di tepi atas, tengah layar. Isinya chevron dan satu baris teks (mis. tanggal/jam). Sudut bawah melengkung 16 px, dan ada telinga cekung 16 px di kiri dan kanan yang menyambung ke tepi atas layar.
- **Expanded:** panel selebar `min(92vw, 630px)`, sudut bawah 28 px, telinga 24 px.
- **Urutan saat expand (0.6 s):** lebar dan tinggi tumbuh bersamaan. Label notch memudar dalam 0.15 s. Konten panel mulai muncul di 0.15 s dan penuh di 0.45 s.
- **Urutan saat collapse:** konten memudar cepat (0.15 s) sementara panel menyusut. Label notch baru muncul di 0.3 s.
- Tidak ada lompatan telinga, tidak ada teks patah, tidak ada scrollbar sesaat.

### Pola B: AppHoverPopover

- Hover ikon dock membuka popover vertikal di sebelah kanan sidebar. Ia mulai dari sliver tipis setinggi 32 px yang berpusat di ikon, lalu melebar ke 215 px dan memanjang ke tinggi isi.
- Telinga cekung muncul di tepi atas dan bawah popover (0 → 20 px) tempat ia menempel ke sidebar.
- Pindah dari ikon A ke ikon B saat popover masih terbuka: popover **tidak menutup**. `top` bergeser mulus dan tinggi berubah mulus sesuai jumlah jendela app baru.
- Mouse keluar: setelah 180 ms popover menyusut kembali ke titik asal (tengah ikon), lalu memudar.
- Menutup satu jendela dari dalam popover mengecilkan tinggi dengan mulus.

---

## 2. Prinsip teknis (kenapa desainnya begini)

**2.1 Tinggi `auto` tidak bisa dianimasikan.** CSS tidak interpolasi dari/ke `auto`. Untuk toggle buka/tutup, pakai grid satu kolom dengan baris yang berpindah `0fr ↔ 1fr`. Anak grid wajib punya `min-height: 0; overflow: hidden`, kalau tidak `0fr` tidak benar-benar nol karena minimum otomatis anak grid adalah `min-content`.

**2.2 Lebar konten dikunci.** Saat shell menyempit dari 630 px ke 176 px, konten tidak boleh ikut menyempit. Beri `.inner` lebar tetap sama dengan lebar penuh, dan letakkan di tengah dengan `margin-left: calc(50% - var(--full-w) / 2)` (persen margin mengacu ke lebar container yang sedang beranimasi). Efeknya seperti mask yang menyempit di atas konten statis.

**2.3 Telinga dianimasikan lewat `@property`.** `radial-gradient(... transparent 24px ...)` tidak bisa di-transition langsung. Daftarkan `--ear` dengan `@property` bertipe `<length>` dan `inherits: true`, lalu pakai `var(--ear)` di width, height, posisi, dan stop gradient. Tanpa `@property`, nilainya lompat.

**2.4 Telinga berada di luar clip.** Elemen root harus `overflow: visible`. Yang `overflow: hidden` adalah `.shell` / `.clip` di dalamnya. Kalau terbalik, telinga ikut terpotong.

**2.5 Pemusatan pakai `transform`.** `left: 50%; transform: translateX(-50%)` tetap terpusat saat `width` berubah, tanpa menganimasikan `left`.

**2.6 Pola B: FLIP.** `top` dan perubahan tinggi akibat ganti isi tidak bisa ditangani CSS transition saja:

- **First:** di event handler (sebelum `setState`), baca `top` dan `height` visual elemen saat ini.
- **Last:** di `useLayoutEffect` setelah React commit, ukur tinggi natural baru (`inner.offsetHeight + border`).
- **Invert + Play:** `el.animate([{from}, {to}])` dengan easing yang sama.

Ukur tinggi natural dari `.inner`, bukan dari root. Tinggi root sedang ditransisikan oleh grid.

---

## 3. Struktur file yang disarankan

```
src/components/morph/
  NotchPanel.tsx
  NotchPanel.css
  useHoverMorph.ts
  AppHoverPopover.tsx
  AppHoverPopover.css
```

Taruh CSS di file CSS biasa (atau CSS Module). **Jangan** menulis morph ini sebagai utility class Tailwind, karena `@property`, variabel yang dianimasikan, dan `grid-template-rows` bertahap lebih aman di CSS murni. Tailwind boleh tetap dipakai untuk konten di dalam panel.

Easing dan durasi dipusatkan di variabel `--morph` pada masing-masing root. Jangan menyalin angka ke banyak tempat.

---

## 4. Pola A: `NotchPanel`

### 4.1 Komponen

State `collapsed` **diangkat ke parent**, karena tombol lain (mis. tombol di sidebar) juga men-toggle panel.

```tsx
// NotchPanel.tsx
import { useId, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import './NotchPanel.css';

type Props = {
  collapsed: boolean;
  onCollapsedChange: (next: boolean) => void;
  label: ReactNode;      // teks di notch saat collapsed, mis. "19 Oct 2026 15:38"
  children: ReactNode;   // isi panel penuh
};

export function NotchPanel({ collapsed, onCollapsedChange, label, children }: Props) {
  const bodyId = useId();

  return (
    <header className="notch" data-collapsed={collapsed}>
      <span className="notch__ear notch__ear--left" aria-hidden="true" />
      <span className="notch__ear notch__ear--right" aria-hidden="true" />

      <div className="notch__shell">
        <button
          type="button"
          className="notch__label"
          onClick={() => onCollapsedChange(false)}
          aria-expanded={!collapsed}
          aria-controls={bodyId}
        >
          <ChevronDown size={14} />
          <span>{label}</span>
        </button>

        <div className="notch__body" id={bodyId}>
          <div className="notch__body-inner">{children}</div>
        </div>
      </div>
    </header>
  );
}
```

Catatan:

- `data-collapsed={collapsed}` dirender React sebagai string `"true"` / `"false"` (khusus atribut `data-*`). Selector CSS memakai `[data-collapsed='true']`.
- Tombol close di dalam panel memanggil `onCollapsedChange(true)`.
- Fokus keyboard: konten yang tersembunyi memakai `visibility: hidden` (lihat CSS), sehingga otomatis tidak bisa difokus. Tidak perlu atribut `inert`.

### 4.2 CSS

```css
/* NotchPanel.css */
@property --ear {
  syntax: '<length>';
  inherits: true;
  initial-value: 0px;
}

.notch {
  --morph: 0.6s cubic-bezier(0.32, 0.72, 0, 1);
  --surface: #1e1e26;
  --full-w: min(92vw, 630px);
  --notch-w: 176px;
  --notch-h: 30px;
  --ear: 24px;

  position: fixed;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  z-index: 40;
  width: var(--full-w);
  background: var(--surface);
  border: 1px solid rgb(255 255 255 / 0.07);
  border-top: 0;
  border-radius: 0 0 28px 28px;
  box-shadow: 0 20px 50px -10px rgb(22 14 32 / 0.55), 0 8px 20px -6px rgb(0 0 0 / 0.35);
  overflow: visible; /* WAJIB: telinga ada di luar kotak */
  transition: width var(--morph), border-radius var(--morph), --ear var(--morph);
}

.notch[data-collapsed='true'] {
  --ear: 16px;
  width: var(--notch-w);
  border-radius: 0 0 16px 16px;
}

/* ---- telinga ---- */
.notch__ear {
  position: absolute;
  top: 0;
  width: var(--ear);
  height: var(--ear);
  pointer-events: none;
}
.notch__ear--left {
  left: calc(-1 * var(--ear));
  background: radial-gradient(circle at 0 100%, transparent var(--ear), var(--surface) calc(var(--ear) + 0.5px));
}
.notch__ear--right {
  right: calc(-1 * var(--ear));
  background: radial-gradient(circle at 100% 100%, transparent var(--ear), var(--surface) calc(var(--ear) + 0.5px));
}

/* ---- tinggi: grid 2 baris [label | body] ---- */
.notch__shell {
  display: grid;
  grid-template-rows: 0px 1fr;
  border-radius: inherit;
  overflow: hidden; /* clip konten, BUKAN telinga */
  transition: grid-template-rows var(--morph);
}
.notch[data-collapsed='true'] .notch__shell {
  grid-template-rows: var(--notch-h) 0fr;
}

/* ---- label notch ---- */
.notch__label {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 0;
  overflow: hidden;
  white-space: nowrap;
  color: #e2869b;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  background: none;
  border: 0;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.15s ease, visibility 0s 0.15s;
}
.notch[data-collapsed='true'] .notch__label {
  opacity: 1;
  visibility: visible;
  transition: opacity 0.25s ease 0.3s, visibility 0s 0.3s;
}

/* ---- body ---- */
.notch__body {
  min-height: 0;   /* WAJIB agar 0fr benar-benar nol */
  overflow: hidden;
}
.notch__body-inner {
  width: var(--full-w); /* kunci lebar: tidak reflow */
  margin-left: calc(50% - var(--full-w) / 2);
  opacity: 1;
  visibility: visible;
  transition: opacity 0.3s ease 0.15s, visibility 0s;
}
.notch[data-collapsed='true'] .notch__body-inner {
  opacity: 0;
  visibility: hidden; /* menyembunyikan dari fokus keyboard setelah animasi selesai */
  transition: opacity 0.15s ease, visibility 0s 0.6s; /* 0.6s = durasi --morph */
}

@media (prefers-reduced-motion: reduce) {
  .notch,
  .notch__shell,
  .notch__label,
  .notch__body-inner {
    transition-duration: 0.01s !important;
    transition-delay: 0s !important;
  }
}
```

Kalau kamu mengubah durasi `--morph`, ubah juga delay `visibility 0s 0.6s` dan `0.3s` pada label. Nilai itu tidak bisa membaca variabel durasi dengan aman, jadi samakan secara manual.

### 4.3 Pemakaian

```tsx
function App() {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      <Sidebar onToggleDashboard={() => setCollapsed(c => !c)} />
      <NotchPanel collapsed={collapsed} onCollapsedChange={setCollapsed} label="19 Oct 2026 15:38">
        <DashboardTabs onClose={() => setCollapsed(true)} />
      </NotchPanel>
    </>
  );
}
```

Jangan render `{!collapsed && <DashboardTabs/>}`. Itu me-unmount konten dan membuat tinggi tidak bisa dianimasikan. Konten tetap ter-mount, disembunyikan lewat CSS.

---

## 5. Pola B: `AppHoverPopover`

### 5.1 Hook `useHoverMorph`

Hook memegang: state buka/tutup, data app yang sedang ditampilkan, timer hover-intent, dan seluruh logika FLIP.

```ts
// useHoverMorph.ts
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const HIDE_DELAY = 180;     // ms, sebelum popover menutup setelah mouse keluar
const CLOSED_H = 32;        // px, tinggi sliver saat collapsed (samakan dengan min-height CSS)
const TOP_DURATION = 500;   // ms, samakan dengan --morph di CSS
const HEIGHT_DURATION = 450;
const VIEWPORT_MARGIN = 20;

type Shown = {
  key: string;          // id app yang sedang ditampilkan. JANGAN di-null-kan saat menutup
  anchorTop: number;    // top saat collapsed (tengah ikon)
  preferredTop: number; // top yang diinginkan saat terbuka (sebelum di-clamp)
};

type Before = { top: number; height: number; wasOpen: boolean; fullyClosed: boolean };

export function useHoverMorph() {
  const ref = useRef<HTMLDivElement>(null);       // root popover
  const innerRef = useRef<HTMLDivElement>(null);  // wrapper konten (untuk ukur tinggi natural)
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);

  const timer = useRef<number | undefined>(undefined);
  const before = useRef<Before | null>(null);
  const topAnim = useRef<Animation | null>(null);
  const heightAnim = useRef<Animation | null>(null);

  const glideTop = (from: number, to: number) => {
    const el = ref.current;
    if (!el) return;
    topAnim.current?.cancel();
    topAnim.current = el.animate(
      [{ top: `${from}px` }, { top: `${to}px` }],
      { duration: TOP_DURATION, easing: EASE, fill: 'forwards' },
    );
  };

  /** Panggil dari onMouseEnter ikon dock. */
  const show = useCallback((key: string, trigger: HTMLElement) => {
    window.clearTimeout(timer.current);

    // FIRST: rekam kondisi visual SEBELUM React merender konten baru
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      before.current = {
        top: r.top,
        height: r.height,
        wasOpen: el.dataset.open === 'true',
        fullyClosed: getComputedStyle(el).opacity === '0',
      };
    }

    const t = trigger.getBoundingClientRect();
    setShown({
      key,
      anchorTop: t.top + t.height / 2 - CLOSED_H / 2,
      preferredTop: t.top - 16,
    });
    setOpen(true);
  }, []);

  const scheduleHide = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(false), HIDE_DELAY);
  }, []);

  const cancelHide = useCallback(() => window.clearTimeout(timer.current), []);

  // LAST + PLAY (A): saat tampil atau ganti app
  useLayoutEffect(() => {
    const el = ref.current;
    const inner = innerRef.current;
    const b = before.current;
    if (!el || !inner || !shown || !b) return;

    // tinggi natural = tinggi konten + border (jangan baca tinggi root: sedang ditransisikan grid)
    const borders = el.offsetHeight - el.clientHeight;
    const natural = inner.offsetHeight + borders;

    const to = Math.max(
      VIEWPORT_MARGIN,
      Math.min(shown.preferredTop, window.innerHeight - natural - VIEWPORT_MARGIN),
    );
    // Dari tengah ikon kalau benar-benar tertutup; kalau tidak, dari posisi visual terakhir
    glideTop(b.fullyClosed ? shown.anchorTop : b.top, to);

    heightAnim.current?.cancel();
    heightAnim.current = null;
    if (b.wasOpen && Math.abs(natural - b.height) > 1) {
      heightAnim.current = el.animate(
        [{ height: `${b.height}px` }, { height: `${natural}px` }],
        { duration: HEIGHT_DURATION, easing: EASE },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  // PLAY (B): saat menutup, menyusut kembali ke titik asal
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open || !shown) return;
    heightAnim.current?.cancel();
    heightAnim.current = null;
    glideTop(el.getBoundingClientRect().top, shown.anchorTop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      topAnim.current?.cancel();
      heightAnim.current?.cancel();
    },
    [],
  );

  return { ref, innerRef, open, shown, show, scheduleHide, cancelHide };
}

export type HoverMorph = ReturnType<typeof useHoverMorph>;
```

Kenapa `before` direkam di event handler dan bukan di effect: saat effect jalan, DOM sudah berisi konten baru, jadi tinggi lama sudah hilang. Posisi dan tinggi visual yang sedang beranimasi hanya bisa dibaca sebelum commit.

Kenapa `top` tidak diberikan lewat `style` React: `top` sepenuhnya dikelola Web Animations API (`fill: 'forwards'`). Kalau juga di-set lewat `style`, dua sumber saling menimpa.

### 5.2 Komponen

```tsx
// AppHoverPopover.tsx
import type { ReactNode } from 'react';
import type { HoverMorph } from './useHoverMorph';
import './AppHoverPopover.css';

type Props = {
  morph: HoverMorph;
  header: ReactNode;    // judul app, badge jumlah jendela, tombol "New"
  children: ReactNode;  // daftar thumbnail jendela
};

export function AppHoverPopover({ morph, header, children }: Props) {
  return (
    <div
      ref={morph.ref}
      className="app-pop"
      data-open={morph.open}
      onMouseEnter={morph.cancelHide}
      onMouseLeave={morph.scheduleHide}
    >
      <span className="app-pop__ear app-pop__ear--top" aria-hidden="true" />
      <span className="app-pop__ear app-pop__ear--bottom" aria-hidden="true" />

      <div className="app-pop__clip">
        <div className="app-pop__inner" ref={morph.innerRef}>
          {header}
          {children}
        </div>
      </div>
    </div>
  );
}
```

### 5.3 CSS

```css
/* AppHoverPopover.css */
@property --ear {
  syntax: '<length>';
  inherits: true;
  initial-value: 0px;
}
/* Jika NotchPanel.css sudah mendaftarkan @property --ear, hapus blok di atas agar tidak ganda. */

.app-pop {
  --morph: 0.5s cubic-bezier(0.32, 0.72, 0, 1);
  --surface: #1a1920;
  --pop-w: 215px;
  --dock-w: 40px;
  --ear: 0px;

  position: fixed;
  left: var(--dock-w);
  top: 0;                 /* top dikelola Web Animations API, bukan CSS */
  z-index: 40;

  display: grid;
  grid-template-rows: 0fr;
  width: 0;
  min-height: 32px;       /* = CLOSED_H di hook */

  background: var(--surface);
  border: 1px solid rgb(255 255 255 / 0.08);
  border-left: 0;
  border-radius: 0 22px 22px 0;
  box-shadow: 0 20px 50px -10px rgb(22 14 32 / 0.55), 0 8px 20px -6px rgb(0 0 0 / 0.35);

  opacity: 0;
  pointer-events: none;
  transition:
    width var(--morph),
    min-height var(--morph),
    grid-template-rows var(--morph),
    --ear var(--morph),
    opacity 0.15s ease 0.3s; /* menutup: pudar belakangan, setelah bentuk menyusut */
}

.app-pop[data-open='true'] {
  --ear: 20px;
  width: var(--pop-w);
  min-height: 0;
  grid-template-rows: 1fr;
  opacity: 1;
  pointer-events: auto;
  transition:
    width var(--morph),
    min-height var(--morph),
    grid-template-rows var(--morph),
    --ear var(--morph),
    opacity 0.12s ease 0s;   /* membuka: langsung terlihat */
}

.app-pop__clip {
  min-height: 0;           /* WAJIB */
  overflow: hidden;
  border-radius: inherit;
}

.app-pop__inner {
  width: calc(var(--pop-w) - 1px); /* kunci lebar (dikurangi border kanan) */
  padding: 12px;
  opacity: 0;
  transition: opacity 0.12s ease;
}
.app-pop[data-open='true'] .app-pop__inner {
  opacity: 1;
  transition: opacity 0.25s ease 0.12s;
}

/* telinga: menempel ke sidebar di atas & bawah popover */
.app-pop__ear {
  position: absolute;
  left: 0;
  width: var(--ear);
  height: var(--ear);
  pointer-events: none;
}
.app-pop__ear--top {
  top: calc(-1 * var(--ear));
  background: radial-gradient(circle at 100% 0%, transparent var(--ear), var(--surface) calc(var(--ear) + 0.5px));
}
.app-pop__ear--bottom {
  bottom: calc(-1 * var(--ear));
  background: radial-gradient(circle at 100% 100%, transparent var(--ear), var(--surface) calc(var(--ear) + 0.5px));
}

@media (prefers-reduced-motion: reduce) {
  .app-pop,
  .app-pop__inner {
    transition-duration: 0.01s !important;
    transition-delay: 0s !important;
  }
}
```

Perhatikan: **`top` tidak ada di daftar `transition`.** Kalau kamu menambahkannya, CSS transition dan WAAPI akan berebut mengendalikan posisi.

### 5.4 Pemakaian

```tsx
function Dock() {
  const morph = useHoverMorph();
  const app = morph.shown ? catalog[morph.shown.key] : null; // shown TIDAK pernah di-null-kan, jadi konten tetap ada saat animasi tutup

  return (
    <>
      <aside className="dock">
        {apps.map(a => (
          <button
            key={a.key}
            onMouseEnter={e => morph.show(a.key, e.currentTarget)}
            onMouseLeave={morph.scheduleHide}
          >
            <a.Icon />
          </button>
        ))}
      </aside>

      <AppHoverPopover
        morph={morph}
        header={app && <PopoverHeader name={app.name} count={app.windows.length} />}
      >
        {app?.windows.map((w, i) => <WindowTile key={w.id} win={w} /* … */ />)}
      </AppHoverPopover>
    </>
  );
}
```

Hal yang sering salah di sini:

- Pakai **`key` yang stabil** (id jendela), bukan indeks array, untuk tile jendela. Saat satu jendela ditutup, React tidak boleh mengganti seluruh daftar.
- `shown.key` jangan di-reset ke `null` di `scheduleHide`. Kalau di-reset, konten popover hilang sebelum animasi menyusut selesai dan tampilannya berkedip kosong.
- Popover dirender **sekali** di level `Dock`, bukan satu per ikon.
- Setelah aksi yang mengubah isi tanpa hover baru (mis. menutup jendela, tombol "New"), panggil lagi `morph.show(key, triggerEl)` dengan ikon yang sama supaya FLIP tinggi berjalan. Simpan elemen ikon aktif di ref bila perlu.

---

## 6. Parameter yang boleh di-tune

| Parameter | Lokasi | Default | Catatan |
|---|---|---|---|
| Durasi/easing notch | `--morph` di `.notch` | `0.6s cubic-bezier(0.32,0.72,0,1)` | Sinkronkan delay `visibility` dan label. |
| Durasi/easing popover | `--morph` di `.app-pop` + `TOP_DURATION` | `0.5s` / `500` | Dua angka ini harus sama. |
| Lebar notch | `--notch-w` | `176px` | Harus muat chevron + teks label. |
| Tinggi notch / sliver | `--notch-h` / `CLOSED_H` + `min-height` | `30px` / `32px` | `CLOSED_H` harus sama dengan `min-height` CSS. |
| Ukuran telinga | `--ear` | notch 24→16, popover 0→20 | Samakan dengan radius sudut layar jika ada. |
| Hover delay | `HIDE_DELAY` | `180` | Naikkan ke ~250 bila popover sering menutup saat kursor bergerak pelan. |

Overshoot (mis. `cubic-bezier(0.34, 1.3, 0.64, 1)`) **jangan dipakai** pada `grid-template-rows` dan tinggi: tinggi bisa sesaat melebihi isi dan terpotong aneh.

---

## 7. Anti-pattern

| Jangan | Karena | Lakukan |
|---|---|---|
| Dua komponen (`<NotchButton/>` dan `<Panel/>`) lalu crossfade | Bukan morph, bentuknya tidak berubah. | Satu elemen dengan state `collapsed`. |
| `transition: height` dengan `height: auto` | Tidak ter-interpolasi, langsung lompat. | `grid-template-rows` atau FLIP. |
| `{collapsed ? null : <Content/>}` | Unmount menghilangkan animasi keluar dan ukuran konten. | Tetap render, sembunyikan via CSS. |
| `overflow: hidden` pada root | Telinga terpotong. | `overflow: hidden` hanya pada `.shell`/`.clip`. |
| Membiarkan konten menyempit bersama shell | Teks patah dan layout bergetar. | Kunci lebar `.inner`. |
| Mengisi `--ear` tanpa `@property` | Telinga lompat. | Daftarkan `@property`. |
| Menambah `top` ke `transition` popover | Berebut dengan WAAPI. | Biarkan `top` hanya dikelola WAAPI. |
| Mengukur tinggi root di `useLayoutEffect` | Nilainya sedang ditransisikan. | Ukur `inner.offsetHeight + border`. |
| `setShown(null)` saat menutup | Konten lenyap di tengah animasi tutup. | Simpan `shown`, ubah hanya `open`. |
| `key={index}` pada tile jendela | Remount tile, mengganggu FLIP. | Pakai id jendela. |

---

## 8. Troubleshooting

| Gejala | Penyebab paling mungkin | Perbaikan |
|---|---|---|
| Panel/popover terbuka tanpa animasi tinggi | `min-height: 0; overflow: hidden` hilang di anak grid. | Tambahkan pada `.notch__body` / `.app-pop__clip`. |
| Telinga lompat, tidak halus | `@property --ear` tidak terdaftar atau `inherits: false`. | Pastikan `inherits: true` dan CSS dimuat. |
| Telinga terpotong separuh | Root punya `overflow: hidden`. | Pindahkan ke wrapper dalam. |
| Teks dashboard reflow saat animasi | Lebar `.inner` tidak dikunci. | `width: var(--full-w)` + `margin-left` kalkulasi. |
| Popover muncul dari posisi acak/ikon sebelumnya | `fullyClosed` salah, atau `before` belum direkam. | Pastikan `show()` merekam `before` sebelum `setShown`. |
| Popover berkedip kosong saat menutup | `shown` di-null-kan. | Jangan reset `shown`. |
| Tinggi lompat saat pindah ikon | Tidak ada FLIP tinggi. | Cek `wasOpen` dan bahwa `natural` diukur dari `inner`. |
| Popover menutup saat kursor menuju ke dalamnya | `HIDE_DELAY` terlalu pendek atau ada celah hover. | Naikkan `HIDE_DELAY`; pastikan popover menempel ke sidebar (`left` = lebar dock). |
| Animasi terasa patah di dev | React `StrictMode` menjalankan ulang effect saat mount. | Efek ini hanya mount-time; abaikan, jangan hapus StrictMode. |
| Peringatan `useLayoutEffect` di SSR | Dirender di server. | Render komponen hanya di client, atau gunakan wrapper `useIsomorphicLayoutEffect`. |
| Fokus keyboard masuk ke konten tersembunyi | `visibility: hidden` tidak diterapkan. | Periksa aturan collapsed `.notch__body-inner`. |

---

## 9. Checklist verifikasi sebelum selesai

Jalankan di browser sungguhan (bukan hanya type-check), lalu centang satu per satu.

**NotchPanel**
- [ ] Klik label notch: panel membuka dengan lebar, tinggi, radius, dan telinga berubah bersamaan, tanpa lompatan.
- [ ] Klik tombol close dan tombol toggle eksternal: panel menutup dengan mulus.
- [ ] Mengecilkan jendela browser ke lebar sempit (mis. 360 px): lebar penuh = `92vw`, tidak ada overflow horizontal.
- [ ] Tab dengan keyboard saat collapsed: fokus tidak masuk ke isi panel.
- [ ] Mengklik toggle dua kali dengan cepat: animasi berbalik arah dari posisi saat itu, tidak berkedip.

**AppHoverPopover**
- [ ] Hover ikon: popover tumbuh dari tengah ikon, telinga ikut membesar.
- [ ] Pindah langsung dari ikon A ke ikon B: popover tidak menutup, `top` dan tinggi bergerak mulus.
- [ ] Mouse keluar: setelah ±180 ms popover menyusut ke titik asal lalu memudar.
- [ ] Hover ulang saat popover setengah menyusut: berbalik arah, tidak melompat ke titik asal.
- [ ] Tutup jendela dari dalam popover: tinggi mengecil mulus.
- [ ] Ikon di dekat bawah layar: popover di-clamp ke dalam viewport.
- [ ] Console bersih dari warning `key` dan `useLayoutEffect`.

**Umum**
- [ ] `prefers-reduced-motion: reduce` membuat perubahan nyaris instan.
- [ ] Tidak ada `transition: all` di salah satu elemen morph.

---

## 10. Kompatibilitas dan batas

- `grid-template-rows` yang dianimasikan: Chrome 107+, Safari 16+, Firefox 66+. Di bawah itu, tinggi lompat.
- `@property`: Chrome 85+, Safari 16.4+, Firefox 128+. Di bawah itu, telinga lompat tetapi bagian lain tetap berjalan.
- Web Animations API (`element.animate`, `getAnimations`): didukung semua browser modern.
- **Perangkat sentuh:** hover tidak ada. Untuk Pola B, sediakan jalur klik/tap yang memanggil `morph.show(...)`, dan tutup dengan tap di luar. Panduan ini tidak mencakup itu.
- Pola ini menggerakkan `width`, `border-radius`, dan `grid-template-rows`, yang memicu layout. Untuk satu-dua elemen ini aman. Jangan menerapkannya pada puluhan elemen sekaligus.
- Library animasi seperti Framer Motion tidak diperlukan. Kalau proyek sudah memakainya, jangan memakai `layout` prop pada root morph. Ia menskala anak-anak dan merusak radius serta telinga. Tetap gunakan pendekatan CSS di atas.
- Jangan tambahkan dependensi baru untuk animasi ini. Satu-satunya yang dipakai di luar React adalah ikon (`lucide-react`), dan itu opsional.
