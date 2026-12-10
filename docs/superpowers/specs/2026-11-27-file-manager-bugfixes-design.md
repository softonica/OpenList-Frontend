# Design — Perbaikan Bug UI File Manager (Frontend)

Tanggal: 2026-11-27 · Ukuran: project (multi-area, frontend only)

## Intent / Kenapa

Setelah file manager dipakai dalam sesi panjang, sejumlah interaksi menjadi
mati atau tidak responsif: klik item tertelan, scroll dan navigasi panah macet,
menu konteks kehilangan submenu, overlay modal menutupi halaman, dan navigasi
Back memulihkan keadaan basi. Investigasi (audit kode + uji runtime Chrome
terhadap `http://127.0.0.1:5244`) menghasilkan laporan berisi 6 kategori temuan.
Seluruh temuan sudah diverifikasi ulang terhadap source `web/` per 2026-11-27
dan dinyatakan valid.

## Goals

- Memperbaiki keenam kategori temuan:
  1. Flag `dragSelecting` macet → klik/item, scroll, dan panah mati.
  2. `<Submenu>` yang di-unmount menghapus listener `"hide"` global.
  3. Race condition `recoverHistory` + snapshot history basi + seleksi tersembunyi
     akibat klik kanan.
  4. Overlay/`body { overflow: hidden }` tertinggal saat animasi exit modal
     tidak selesai; shortcut `Ctrl+K` aktif walau indeks pencarian mati.
  5. `keyPressed["Shift"]` macet saat fokus jendela berpindah.
  6. Bug komponen/reaktivitas: indeks folder di layout Image, sticky props,
     job poller, token Hope UI, `PackageDownloadModal`, QR `DetailSidebar`,
     side-effect di memo, computation di luar `createRoot`, kebocoran `useTitle`.
- Regression test untuk logika murni yang bisa dijalankan tanpa DOM.
- `pnpm lint` dan `pnpm build` lulus; verifikasi manual di Chrome untuk
  perilaku DOM/reaktivitas.
- Dokumentasi wajib workspace: `CATATAN.md` + `web/CHANGELOG.md` (`[Unreleased]`).

## Non-goals

- Tidak patch `node_modules` (`@viselect/vanilla`, `solid-contextmenu`,
  `@hope-ui/solid`) dan tidak menambah/menupgrade dependency.
- Tidak mengubah server/API atau kontrak request.
- Tidak refaktor arsitektur besar (migrasi store, penggantian library UI).
- Tidak mengubah perilaku yang disengaja: mode `disable_while_checked`,
  shortcut, atau alur batch rename yang sukses.

## Constraints

- Perubahan hanya di repo `web/` (SolidJS + Vite).
- SolidJS: tidak menulis signal di dalam fungsi pembaca/`createMemo`; efek
  dan listener harus dilepas di `onCleanup`.
- Test runner existing: `node --experimental-strip-types --test` dengan daftar
  file eksplisit di `package.json`. `jsdom` sudah dipasang → test DOM/reaktivitas
  dimungkinkan lewat setup global `document`/`window` sebelum import.
- Lint: `pnpm lint` = `tsc --noEmit` + `eslint . --quiet` (flat config
  `eslint.config.js` dengan plugin `@eslint/js`, `typescript-eslint`,
  `eslint-plugin-solid`). Aturan yang tabrakan dengan konvensi lama diturunkan
  ke `warn`/`off`; gunakan `pnpm lint:eslint` untuk melihat warning.
- Bahasa dokumen: Bahasa Indonesia. Identifier/comment kode: Inggris.

## Approaches

|     | Cara                                                              | Status                                                                                         |
| --- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A   | Fix terarah di kode aplikasi + ekstrak helper murni untuk di-test | **DIPILIH** — sesuai rekomendasi laporan, tidak menyentuh dependency                           |
| B   | Patch `node_modules` via `patch-package`                          | ditolak — patch hilang saat `pnpm install`, dan bug context-menu bisa dihindari dari kode kita |
| C   | Upgrade `@viselect` / `solid-contextmenu` / `@hope-ui/solid`      | ditolak — perubahan API besar, risiko regresi di luar scope perbaikan                          |

## How (keputusan implementasi)

### 1. Drag-select (`src/pages/home/folder/helper.ts` + item components)

- Ekstrak state drag ke modul murni `src/utils/drag-selection-state.ts`:
  `beginDrag()`, `endDrag()`, `isDragClick(event?)`.
  - `beginDrag()` menandai drag aktif.
  - `endDrag()` menyimpan `endedAt = Date.now()` dan mematikan flag.
  - `isDragClick(e)` benar hanya jika flag masih aktif **atau** `Date.now() -
endedAt < 300` ms, dan `e?.detail !== 0` (klik keyboard tidak pernah
    ditelan). Touch tap tidak diblokir.
- `helper.ts`:
  - `selection.on("start", …)` → `beginDrag()` **hanya di dalam guard
    `ev.type === "mousemove"` yang sudah ada** (klik biasa/mousedown tanpa
    gerakan harus tetap normal); `selection.on("stop", …)` → `endDrag()`
    (viselect memancarkan `stop` setelah drag normal).
  - Pasang listener capture tambahan: `document.mouseup`, `pointercancel`,
    `touchend`, `touchcancel`, `window.blur`, dan `visibilitychange` (saat
    `hidden`). Semua memanggil `endDrag()`. Untuk mode drag aktif, panggil juga
    `selection.cancel()` — API resmi viselect yang melepaskan listener
    `mousemove`, `wheel` (`passive:false`), dan `keydown` Arrow serta
    `_clippingElement`. Ini memulihkan scroll/navigasi saat mouse dilepas di
    luar viewport.
  - `onCleanup`: hapus semua listener, `selection.cancel()`,
    `selection.destroy()`, `endDrag()`.
  - Mode non-mouse: simpan referensi elemen hasil `querySelector` sekali per
    efek, pasang `mousedown` + listener reset yang sama, hapus di cleanup.
  - `registerSelectContainer(el?: HTMLElement)` menerima ref opsional agar
    tidak selalu bergantung `document.querySelector(".viselect-container")`.
- `ListItem.tsx`, `GridItem.tsx`, `ImageItem.tsx`: `isDragSelection(e)` kini
  menerima event klik; `e.preventDefault()` tetap di baris pertama, tetapi
  klik keyboard/touch tidak pernah diblokir oleh sisa state drag.

### 2. Context menu (`src/pages/home/folder/context-menu.tsx`)

- Hilangkan tiga `<Show>` yang membungkus `<Submenu>`; jadikan semua `<Submenu>`
  statis dan gunakan prop `hidden` (didukung pustaka):
  - "Open with": `hidden={() => openWithPreviews().length === 0}`.
  - "Play with": pindah keluar dari `<Show when={oneChecked()}>`; item di
    dalamnya diberi `hidden={() => !oneChecked()}`.
  - "Copy link" & "Download" (multi-select): `hidden={() => oneChecked() ||
!haveSelected()}`.
- Tidak ada `<Submenu>` yang unmount/remount → `L.off("hide")` saat unmount
  tidak lagi menghapus listener `"hide"` milik submenu lain / `archive.tsx`.
- Klik kanan tetap memanggil `selectIndex(index, true, true)` agar aksi menu
  yang memakai `selectedObjs()` bekerja. Seleksi tersembunyi yang tertinggal
  dibersihkan saat mode checkbox dinyalakan (lihat §3/§6) — **bukan** dengan
  backup/restore di `onHidden`. Keputusan ini menghindari dua source of truth
  seleksi dan menghindari risiko restore menghapus hasil aksi menu yang sah
  (rename/copy_link/download) atau membingungkan modal yang dibuka dari menu.

### 3. History & seleksi (`src/store/history.ts`, `hooks/usePath.ts`, `pages/home/Obj.tsx`)

- `recordHistory`:
  - Snapshot disanitasi: `err = ""`, dan `objs[i].selected = false` untuk
    semua item; `FetchingMore` → `Folder`.
  - `HistoryMap` dibatasi mis. 30 entri dengan eviksi LRU (entri terlama
    dihapus saat melewati batas) agar memori tidak naik terus.
- `recoverHistory`:
  - Token sequence modul (`let recoverToken = 0`). Naikkan token dan cek
    **sebelum mutasi apa pun** (`setGlobalPage`, `setState`) serta sebelum dan
    sesudah tiap `await`. Jika token tidak sama, return tanpa menyentuh
    `objStore`, `globalPage`, atau `scroll`.
  - `cancelRecovery()` diekspor, dipanggil dari `handlePathChange()` sebelum
    memilih cabang history dan dari `clearHistory()`.
- `usePath.ts`: **tidak diubah** pada cabang error `onlyList` (pemanggil
  `onlyList=true` hanya `video_box.tsx`). Layar Error saat Back berasal dari
  `err` yang ikut tersimpan di snapshot → cukup diselesaikan oleh sanitasi
  `err` di `recordHistory`.
- Seleksi tersembunyi (klik kanan & batch rename): `toggleCheckbox()` saat
  mengaktifkan mode checkbox menghapus semua `selected` dan mereset
  `lastChecked`. Ini menutup satu-satunya jalur tempat seleksi tersembunyi
  menjadi aktif (`toggleWithClick()` mensyaratkan `checkboxOpen()`).
  Tidak ada modul backup seleksi baru.

### 4. Modal / Drawer (`Search.tsx`, `LocalSettings.tsx`, `ModalWrapper.tsx`, `BatchRename.tsx`, `FolderTree.tsx`)

- `blockScrollOnMount={false}` eksplisit di semua modal/drawer yang rentan:
  Search (aktifkan baris yang dikomentari), Drawer `LocalSettings`, modal
  preview `BatchRename`, modal `FolderTree`, dan default `ModalWrapper`
  (`props.blockScrollOnMount ?? false`).
- Alasan: menghindari `disablePageScroll` + focus trap yang meninggalkan
  `body { overflow: hidden }` dan overlay saat `transitionend` tidak terpicu.
- `Search.tsx`: shortcut `Ctrl+K` dan handler `bus "tool" "search"` hanya
  berjalan bila `getSetting("search_index") !== "none"` (selaras dengan
  `Header.tsx`).

### 5. `keyPressed` (`src/store/key-event.ts`)

- Ekstrak modul murni `src/utils/key-state.ts`: `keyPressed`, `pressKey`,
  `releaseKey`, `clearAllKeys()`.
- `key-event.ts`: `keydown` → `pressKey`, `keyup` → `releaseKey`, plus
  `window.blur` dan `document.visibilitychange` (hidden) → `clearAllKeys()`.
- `obj.ts` tetap mengimpor `keyPressed` dari modul baru.

### 6. Bug komponen & reaktivitas

- `Images.tsx`: iterasi `objStore.objs` langsung dengan `<Show when={obj.is_dir}>`
  di dalam `<For>`, sehingga `i()` adalah indeks asli — bukan indeks hasil
  `.filter()`. `ImageItem` sudah memakai indeks asli dan tidak diubah.
- `Header.tsx:92` & `Nav.tsx:58`: `{...stickyProps()}` (bukan referensi memo).
- `Right.tsx`:
  - `fetchJobs`: flag `fetching` (guard in-flight); `clearInterval` di cleanup
    sudah ada dan dipertahankan.
  - Tautan `/@manage/tasks`: ganti token inline `$xs` dengan
    `var(--hope-fontSizes-xs)`.
  - `batch_rename`: `selectAll(true)` tetap dipakai agar modal bekerja;
    seleksi tersembunyi yang tertinggal setelah cancel dibersihkan oleh guard
    `toggleCheckbox()` di atas (§3), tanpa mekanisme restore yang bisa
    mengubah hasil rename sukses.
- `Download.tsx`:
  - Handler `package_download`: `if (!UserMethods.is_admin(me()) &&
!getSettingBool("package_download")) return`.
  - `onClose` dibungkus untuk `setShow("pre_tips")` sebelum menutup modal.
- `DetailSidebar.tsx`: QR dibuat di dalam `createEffect` yang mengikuti
  `currentObjLink()`, dengan flag pembatalan agar hasil lama tidak menimpa
  hasil baru saat Next/Prev preview (`replace()`).
- `obj.ts`:
  - `layout()` hanya membaca `_layout()`; pembaruan `_setLayout` dipindah ke
    `createEffect` yang mengikuti `pathname()`/setting.
  - Signal/memo/store level-modul (`selectedNum`, `_layout`, `_checkboxOpen`,
    `_password`, `uploadConfig`, `shouldKeepState`) dibuat di dalam
    `createRoot(() => …)` lalu di-destructure, menghilangkan 8 warning
    "computations created outside a createRoot".
- `video_box.tsx`: `setVideoName` dan `handleFolder()` dipindah keluar dari
  `createMemo` ke `createEffect` agar memo murni (tanpa request API / mutasi
  `objStore`).
- `audio.tsx`: simpan owner dengan `getOwner()` saat setup, lalu panggil
  `useTitle(current.name)` di dalam `runWithOwner(owner, …)` pada listener
  `ap.on("play")`.
- `useTitle.ts`: perbaiki `for (const key in valids)` → `for (const key of
valids)` agar cleanup mengembalikan status effect dan `useObjTitle` tetap
  diperbarui.

### Test (TDD)

Modul helper murni baru wajib punya test `node:test` yang ditulis **sebelum**
implementasi dan dilihat gagal lebih dulu:

- `src/utils/drag-selection-state.test.js` — TTL 300 ms, klik keyboard
  (`detail === 0`) tidak ditelan, reset setelah `endDrag()`.
- `src/utils/history-snapshot.test.js` — sanitisasi `err`/`selected`,
  normalisasi `FetchingMore`, batas LRU.
- `src/utils/request-sequence.test.js` — token sequence menolak hasil usang.
- `src/utils/key-state.test.js` — `press`/`release`/`clearAll`.
- `src/utils/single-flight.test.js` — guard in-flight untuk `fetchJobs`.

Daftar file test ditambahkan ke script `test` di `package.json`. Untuk modul
yang menyentuh DOM (`key-event.ts`, `helper.ts`), test memakai `jsdom`:
`setUp` global `window`/`document`, import modul secara dinamis, lalu
`dispatchEvent` untuk mensimulasikan `keyup`/`blur`/`mouseup`.

## Verifikasi

- `pnpm lint` (tsc + ESLint) dan `pnpm build` di `web/`.
- `pnpm test` — semua test lulus, termasuk helper baru dan test DOM.
- Smoke manual di Chrome (basis `pnpm dev` + backend `127.0.0.1:5244`):
  drag-select lalu klik item; lepas mouse di luar viewport (scroll + panah
  pulih); toggle 1 item ↔ banyak ↔ 0 sambil buka/tutup context menu; Back
  cepat lalu klik folder lain; buka/tutup berulang LocalSettings/Search;
  Shift+Alt+Tab lalu klik checkbox; klik kanan lalu nyalakan checkbox;
  `Ctrl+K` dengan `search_index = none`; Next/Prev preview pada file detail.

## Keputusan reviewer (call saya, bukan pertanyaan untuk user)

- **Backup/restore seleksi di `onHidden` dibatalkan.** Menentukan "ada aksi
  menu atau tidak" tidak andal (sebagian item emit bus `"tool"`, sebagian
  langsung memanggil helper). Risikonya: seleksi hasil aksi sah ikut
  dikembalikan, atau modal yang dibuka dari menu membaca seleksi yang sudah
  di-restore. Pengganti: `toggleCheckbox()` membersihkan seleksi saat mode
  checkbox dinyalakan — menutup klik kanan **dan** batch rename sekaligus.
- **`beginDrag()` tetap bersyarat `ev.type === "mousemove"`**, sesuai kode
  lama. Memanggilnya untuk tiap `start` akan membuat klik biasa tertelan.
- **`onlyList` di `usePath.ts` tidak diubah**; layar Error saat Back cukup
  diselesaikan dengan sanitasi `err` di `recordHistory`.
- **Token `recoverHistory` dicek sebelum mutasi apa pun**, termasuk
  `setGlobalPage`/`setState` sebelum `await` pertama.

## What's left to the builder

- Nama konstanta batas `HistoryMap` (disarankan `30`) dan TTL drag (disarankan
  `300` ms) — bisa disesuaikan bila ada pertimbangan UX.
- Urutan pengerjaan per file; disarankan helper murni + test lebih dulu, lalu
  komponen, lalu dokumentasi.

## Dokumentasi (Definition of Done)

- `CATATAN.md` → entri "Riwayat Kerja" dengan tanggal, gejala, akar masalah,
  fix, hasil verifikasi, dan daftar file.
- `web/CHANGELOG.md` → entri `[Unreleased]` pada kategori `Fixed` (dan
  `Changed` bila ada perubahan perilaku).
