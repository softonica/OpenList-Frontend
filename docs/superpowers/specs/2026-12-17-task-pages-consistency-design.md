# Design Spec: Konsistensi Halaman Task (Encode Jobs, Copy/Move/Extract/Download, Muxer/Demuxer)

**Tanggal:** 2026-12-17
**Status:** Diimplementasikan
**Acuan visual:** Encode Batch (`/@manage/tasks/encode-batch`) + prototype `https://01a285b2-e3a4-70f1-952f-eccbb4575b2a.arena.site/`
**Halaman:**

- `/@manage/tasks/encode` (Encode Jobs)
- `/@manage/tasks/copy`, `/@manage/tasks/move`, `/@manage/tasks/decompress`, `/@manage/tasks/offline_download` (serta Upload & Seed yang memakai komponen sama)
- `/@manage/tasks/muxer-tasks`, `/@manage/tasks/demuxer-tasks`
- `/@manage/tasks/muxer`, `/@manage/tasks/demuxer`

---

## 1. Tujuan

Semua halaman task memakai bahasa visual yang sama agar mudah dikenali dan diingat: kartu gelap/terang slate–indigo–sky, section header uppercase kecil, pill status, input/select 36px, tombol utama/label 32px (`sm`) dan tombol kecil item 24px (`xs`), ikon Tabler (`solid-icons/tb`), tanpa title/deskripsi halaman yang tidak perlu, serta tanpa overflow horizontal pada halaman di mobile.

## 2. Modul UI bersama: `src/pages/manage/tasks/taskUi.tsx`

Diekstrak dari Encode Batch supaya seluruh halaman task memakai token yang sama:

- `lightPalette` / `darkPalette` / `Palette` / `BadgeTone` + `toneStyles`.
- `useTaskPalette()` mengikuti `useColorMode()`.
- `taskCssVars(p)` memetakan palet ke CSS variable `--eb-*` (card, panel, border, text, muted, indigo, sky, emerald, rose, amber, dll).
- `taskPageCss` menyeragamkan `.hope-input`, `.hope-select__trigger`, `.hope-form-label`, `.hope-checkbox__label`, `.hope-switch__label`.
- Komponen: `TaskPage` (root `maxW=1152px` + CSS vars), `TaskCard`, `TaskToolbar`, `TaskButtonRow`, `TaskSectionTitle`, `TaskPill`.
- `encodeStatusTone` untuk status encode.
- `TaskButtonRow` membuat baris tombol banyak menjadi satu baris yang bisa di-scroll ke samping pada mobile (`nowrap` + `overflow-x: auto`, `WebkitOverflowScrolling: touch`, scrollbar 4px) dan kembali wrap mulai `@sm` (640px). Child tidak menyusut (`flex-shrink: 0`).
- Encode Batch, Encode Jobs, Encode Job Card, Tasks/Task, MediaTasks/MediaJobCard, Muxer, dan Demuxer memakai modul ini.

## 3. Encode Jobs (`Encode.tsx` + `EncodeJobCard.tsx`)

- Title + deskripsi halaman dihapus; root `TaskPage`/setara `maxW=1152px`.
- Dua card utama: **Active** dan **Finished**.
- **Active**: header ikon + ringkasan `1 encoding · 1 paused · 1 waiting` + slot dots; alert amber bila ada job paused yang menahan slot dengan tombol `Resume all`/`Cancel paused`; toolbar berisi select-all checkbox, `Pause`, `Resume`, `Cancel`, `Expand all`, `Refresh`, filter, dan sort (`Active`/`Newest`) di dalam `TaskButtonRow`; daftar `EncodeJobCard` responsif; Paginator.
- **Finished**: header ikon + toolbar `TaskButtonRow` (select-all, `Clear`, `Delete`, `Expand all`, `Refresh`), filter, sort select + tombol arah, dan list card per job (status pill, id, nama file + direktori + output path, progress, speed/ETA, error alert, `Details`/`Delete`, panel detail grid) tanpa tabel `minW 1280px`.
- `EncodeJobCard` memakai palet/taskUi: card panel `rounded 8px`, pill status/chip, progress strip dengan warna palet, stat/detail label uppercase 10px, tombol aksi `xs` berlabel `Pause`/`Resume`/`Cancel`/`Details`, modal konfirmasi cancel inline tetap ada, detail expand tetap lengkap.
- Salinan `manage.encode_admin` dipendekkan (`Active`, `Finished`, `Clear`, `Delete`, `Pause`, `Resume`, `Cancel`, `Details`, `No jobs`, dll) dan mojibake `Â·`/`â†’` diperbaiki.

## 4. Halaman task berbasis `Tasks.tsx` / `Task.tsx`

Berlaku untuk Copy, Move, Decompress (Extract), Offline Download, Upload, dan Seed.

- `TypeTasks` & `Tasks` memakai `TaskPage`/`TaskCard`/`TaskToolbar`/`TaskSectionTitle`/`TaskPill`; page title/deskripsi panjang dihapus.
- Halaman dengan dua jenis task (Decompress: Extract+Upload, Offline Download: Download+Transfer, Seed: Generate+Save) memakai label grup singkat uppercase (`Extract`, `Upload`, `Download`, `Transfer`, `Generate`, `Save`).
- Tiap status (`Running`, `Completed`) berupa card dengan:
  - Toolbar `TaskButtonRow`: select-all, `Expand all`/`Fold all`, tombol aksi (`Refresh`, `Retry failed`, `Clear`, `Clear succeeded`, `Retry`, `Delete`/`Cancel` sesuai status), filter, sort select + tombol arah, checkbox `Only mine` (admin).
  - Daftar baris card responsif: checkbox, status pill + pill creator (admin), tombol aksi `xs`, judul task (hasil analyzer), progress bar palet + persentase + kecepatan; detail expand berisi grid label uppercase (time elapsed, attribute analyzer, status, error) dengan link berwarna aksen.
- Sorting dipertahankan (Name/Creator/State/Progress) lewat select + tombol arah; seluruh handler bulk/clear/retry/filter/refresh/polling 2 detik tidak berubah.
- Tidak ada tabel `minW 1024px`/scroll horizontal halaman; baris tombol panjang scroll horizontal di mobile.

## 5. Muxer Tasks / Demuxer Tasks (`MediaTasks.tsx` + `MediaJobCard.tsx`)

- Root `TaskPage`; title/deskripsi dihapus; dua card `Active` dan `Finished`.
- Ringkasan overview (Capacity, Active, seluruh jumlah status) menjadi deretan `TaskPill` yang wrap rapi, bukan kartu 8.5rem.
- **Active**: kartu `MediaJobCard` responsif dengan palet bersama: status/kind/mode pill, progress bar palet, grid Created/Started/Finished/Phase, Source/Destination, error alert, warning, tombol `Cancel`/`Details`, panel detail + outputs/warnings/source outcomes, modal konfirmasi cancel tetap ada.
- **Finished**: toolbar `TaskButtonRow` (select-all, `Refresh`, `Retry`, `Delete`, `Clear`), search, status filter, sort select + tombol arah; list card per job (status pill, kind pill, id, nama, source, destination, Progress/Phase/Time, error alert, `Details`/`Retry`, expanded detail grid + outputs/warnings/source outcomes) menggantikan tabel `minW 1200px`.
- Modal konfirmasi delete/clear tetap dipertahankan.

## 6. Muxer & Demuxer (halaman tool)

- Root `TaskPage` (`maxW=1152px`), title/deskripsi dihapus, alert capability/error memakai palet amber/rose dengan ikon.
- Input/select/checkbox/FormLabel memakai CSS `taskPageCss`; semua `FormControl` lebar tetap dibuat responsif (`$full` di mobile, lebar rem mulai `@sm`).
- **Demuxer**: grid dua kolom `@xl` (`minmax(0,2fr) minmax(0,1fr)`): card Source + daftar stream di kiri, card Output sticky di kanan (sama seperti Encode Batch). Tabel stream `minW 980px` diganti daftar card stream responsif (pill index/kind/default/forced/extractable/unsupported, metadata grid Language/Title/Duration/Video/Audio, alasan unsupported) tanpa scroll horizontal. Planned outputs, warning konflik/atomic, checkbox, tombol `Start`, dan hasil submit ada di card Output.
- **Muxer**: tab Manual/Batch (`size="sm"` + ikon), konten dalam `TaskCard`; heading besar (`Heading size="lg"`) diganti `TaskSectionTitle` uppercase 12px dengan ikon; daftar track/subtitle/batch group memakai panel `rounded 8px` palet; semua Badge diganti `TaskPill`; ikon Tabler ditambahkan di tombol utama; timeline memakai CSS variable palet. Seluruh state, validasi, probe, submit, batch scan/validate, dan modal picker tidak berubah.
- Salinan `manage.demuxer`, `manage.muxer`, `manage.media_tasks` dipendekkan agar konsisten (`Source`, `Output`, `Start`, `Jobs`, `Details`, `Delete`, `Clear`, `Search`, `All`, dll).

## 7. Scroll horizontal baris tombol di mobile

`TaskButtonRow` dipakai pada:

- Toolbar kiri Running/Completed di `Tasks.tsx` (Copy, Move, Decompress, Offline Download, Upload, Seed).
- Toolbar kiri Finished di `MediaTasks.tsx` (Muxer Tasks, Demuxer Tasks).
- Toolbar kiri card Active & Finished di `Encode.tsx` (Encode Jobs).
- Baris tombol watcher (`Save`, `Scan now`, `Jobs`, `Clear`) di `EncodeBatch.tsx`.

Pada `<640px` baris menjadi satu baris yang bisa di-scroll ke samping; mulai `@sm` kembali wrap normal. Ini menghilangkan tumpukan tombol multi-baris di mobile tanpa membuat halaman overflow horizontal.

## 8. Verifikasi

- `npx tsc -p tsconfig.json --noEmit` PASS.
- `npx eslint src/pages/manage/tasks --quiet` PASS.
- `pnpm test` 112/112 PASS.
- JSON `manage.json` & `tasks.json` valid.
- Audit browser (mock API) 1440x1000, 390x844, 320x720 (plus 820x1180 untuk Encode Jobs): `documentElement.scrollWidth == innerWidth`, tidak ada elemen overflow di luar container scroll horizontal yang disengaja, tidak ada runtime error; baris tombol mobile `scrollWidth > clientWidth` sesuai desain dan dapat di-scroll.
- Audit state terisi (Demuxer dengan stream + planned outputs, Muxer dengan video track) dan semua halaman task kosong/berisi: tanpa overflow halaman.
- `pnpm build` sukses; binary live `/opt/openlist/openlist` dibangun ulang dan di-restart.

## 9. Revisi minimalis (2026-12-17, susulan)

- **Status tanpa teks, hanya warna border**: seluruh item task memakai `statusBorderColor(tone, palette)` pada border card/baris; pill status teks dihapus dari `Task`, `EncodeJobCard`, `Encode` Finished, `MediaJobCard`, `MediaTasks` history, `EncodeBatch` watcher, dan `BatchResultsTable` Muxer. Pemetaan tone: running/encoding/processing = indigo; waiting/pending/paused/validating = amber; downloading/uploading = sky; success/done/succeeded = emerald; failed/error/rejected = rose; cancelled = neutral. Label status tetap tersedia lewat `title`. `EncodeBatch` daftar file memakai aksen border kiri status.
- **Tombol tanpa ikon & tanpa dekorasi**: semua `leftIcon`/ikon di dalam tombol, ikon dekoratif (section title, ikon film kartu, ikon alert, ikon file/folder picker), `ModalCloseButton`, dan `IconButton` folder dihapus; `FolderPicker` memakai tombol teks `Choose`.
- **Filter/sort teks saja**: `Tasks`, `Encode` Active/Finished, dan `MediaTasks` hanya menampilkan input teks filter/search; select sort, tombol arah, checkbox `Only mine`, status filter, dan opsi sort `Status` dihapus. Opsi default internal dipertahankan (tasks urut nama; Media Tasks `created_at desc`; Encode Jobs Active newest, Finished `created_at desc`).
- Verifikasi ulang: `tsc`, `eslint`, `pnpm test` 112/112, `pnpm build`; audit browser dev 1440/820/390/320 untuk Copy, Muxer Tasks, Encode Jobs, Encode Batch, serta Muxer/Demuxer populated 1440/390/320: tanpa overflow halaman dan tanpa runtime error. Binary live diperbarui (`Built At 2026-12-17T22:58:49Z`, SHA256 `ed3697450b7cc9492b4326864285bda4210807296ad92e3b73aab0a4085ded0f`).

## 10. Fix reaktivitas Details/Expand All/Fold All (2026-12-17, bugfix)

- Root cause: `Tasks.tsx` memutasi `task.local` in-place dan mengembalikan array dengan referensi object task yang sama; `<For>` tidak re-render sehingga section Completed (tanpa polling) tidak pernah menampilkan panel detail / Expand / Fold; Running hanya ter-update setelah polling 2 detik.
- Fix: update immutable `{ ...task, local: ... }` di `getLocalSetter`, `selectAll`, dan `expandAll`.
- Verifikasi: CDP mock pada Move menunjukkan Details membuka panel langsung di Running & Completed, Expand All/Fold All berfungsi (Completed 2 kartu, Running 1 kartu); Copy, Decompress, Offline Download, Muxer Tasks, Demuxer Tasks, serta Encode Jobs (Active & Finished) Details/Expand All/Fold All juga diverifikasi bekerja. `tsc`, `eslint`, `pnpm test` 112/112, `pnpm build` PASS; binary live `Built At 2026-12-17T23:13:16Z`, SHA256 `c1c158771d1c22061eaed472bdd346cd82e7fb1205768d502d561edf0878adad`.

## 11. Auto-refresh section Completed (2026-12-17, bugfix pagination)

- Root cause: section Completed tidak polling sehingga task copy yang baru selesai tidak masuk daftar Completed/pagination sampai browser refresh.
- Fix: `TypeTasks` mengoordinasikan trigger refresh dari Running (`onTasksChanged` saat signature id task aktif berubah) ke Completed (`refreshTrigger`, dengan antrean `pendingAutoRefresh` jika refresh sedang berjalan). Berlaku untuk semua halaman yang memakai `TypeTasks` (Copy, Move, Decompress, Offline Download, Upload, Seed).
- Verifikasi: CDP mock sebelum fix `doneGets=1` pager `[]`; setelah fix task selesai tanpa reload memicu `doneGets=2`, pager `["1","2"]` muncul dengan 25 task Completed. Regresi Details/Expand/Fold Move tetap lulus; `tsc`, `eslint`, `pnpm test` 112/112, `pnpm build` PASS; binary live `Built At 2026-12-17T23:28:44Z`, SHA256 `fda39ac6aaedba9bdd86241d5b575bb56fcfef3818914a4739878aac330f39e0`.
