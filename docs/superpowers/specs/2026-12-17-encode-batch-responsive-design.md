# Design Spec: Layout Responsif Halaman Encode Batch (mengikuti prototype)

**Tanggal:** 2026-12-17
**Status:** Diimplementasikan
**Prototype acuan:** `https://01a285b2-e3a4-70f1-952f-eccbb4575b2a.arena.site/`
**Scope:** `OpenList-Frontend/src/pages/manage/tasks/EncodeBatch.tsx`, `OpenList-Frontend/src/components/FolderPicker.tsx`, `OpenList-Frontend/src/lang/en/manage.json`
**Halaman:** `http://localhost:5255/@manage/tasks/encode-batch`

---

## 1. Ringkasan

Layout halaman Encode Batch diubah mengikuti desain prototype: dua card utama (konten sumber/watcher/file di kiri, Profile di kanan dan sticky pada layar lebar), kartu watcher dan daftar file responsif tanpa scroll horizontal, serta seluruh teks dibuat seminimal mungkin. Title dan deskripsi halaman dihilangkan. Shell aplikasi (header + sidebar OpenList) tetap dipertahankan.

Breakpoint yang dipakai: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px (token Hope UI).

## 2. Perubahan Layout

### 2.1 Grid halaman

- Root halaman `maxW="1152px"`, `mx="auto"`, grid:
  - `< 1280px`: satu kolom (`minmax(0, 1fr)`), card utama lalu card Profile.
  - `>= 1280px` (`@xl`): dua kolom `minmax(0, 2fr) minmax(0, 1fr)`, gap 14px, `alignItems="start"`; card Profile `position: sticky; top: 16px`.
- Mengapa `@xl`, bukan `@lg`: pada aplikasi nyata sidebar 224px masih tampil mulai 640px sehingga pada 1024px kolom kanan terlalu sempit untuk grid 2 kolom Profile. Dengan `@xl` kolom kanan cukup lebar.

### 2.2 Card utama (kiri)

Berisi berurutan:

1. **Folder**: grid 1 kolom di mobile, 2 kolom di `@sm`; label `Input` / `Output`; `FolderPicker` dengan input monospace.
2. **Warning folder sama** (jika `sameDir()`): alert amber dengan ikon, teks minimal.
3. **Opsi**: checkbox `Subfolders` (area klik 36px) + input `Extensions`, grid 1 kolom di mobile / 2 kolom di `@sm`.
4. **Action bar**: kotak gelap berisi tombol `Scan` (accent solid + ikon cari), status `N found`/`N waiting`, dan tombol `Start All` (info solid + ikon play) yang full-width di mobile (`< 640px`) dan auto di `>= 640px`.
5. **Watcher** (dipisah border atas):
   - Switch `Auto-encode` + badge status `Enabled`/`Paused` (pill dengan titik warna).
   - Kotak waktu `Last scan` / `Next scan` (grid 1 kolom di mobile, 2 kolom di `@sm`).
   - Badge jumlah status yang bisa diklik sebagai filter (`Waiting`, `Ready`, `Queued`, `Done`, `Rejected`); filter aktif punya ring; filter `Waiting` mencakup status `validating`.
   - Tombol aksi `Save`, `Scan now`, `Jobs`, `Clear` dengan ikon; grid 2 kolom di mobile, flex-wrap di `@sm`; tinggi 32px (`size="sm"`).
   - Daftar item watcher berupa kartu: baris atas badge status + `job_status` + tombol `Retry`/`Delete` (`size="xs"` 24px); nama file bold, baris direktori (monospace, truncate) + ukuran file; alert error merah bila ada. Daftar dipotong 4 item dan tombol `Show all (N)` / `Less` muncul bila item terfilter > 4.
6. **Files** (jika ada hasil scan, dipisah border atas):
   - Header `Files (N)`, jumlah `N selected`, tombol `Clear` / `Select all`.
   - Container list border dengan header kolom `File | Size | Result` (hanya tampil `@md` ke atas).
   - `< 768px`: layout mobile (checkbox, nama file wrap, baris path truncate + ukuran + badge status, error di bawah).
   - `>= 768px`: grid `minmax(0,1fr) 84px 140px` (checkbox + nama/path, ukuran rata kanan, badge hasil + error rata kanan).
   - Baris bisa diklik untuk memilih/membatalkan file; checkbox individual tersedia. `Start All` hanya mengantrekan file terpilih (disabled bila tidak ada yang dipilih). Scan baru memilih semua file hasil scan.

### 2.3 Card Profile (kanan)

- Header: ikon slider + `Profile` + badge `CPU`/`GPU`.
- Grid 2 kolom tetap (`repeat(2, minmax(0,1fr))`), gap 10px: `Codec`, `Encoder`, `CRF`/`CQ`, `Preset`, `Audio`, `Subtitle`. Input/select tinggi 36px, font 12px, border dan background gelap; label 11px muted.
- Hint preset (`medium → p6`) tetap tampil; hint kualitas CRF dihilangkan karena tidak penting.
- Checkbox `Delete source` dalam baris kotak full-width.
- Alert hint GPU unavailable (amber) bila codec AV1 tanpa GPU.
- Semua nilai, opsi, handler, clamping CRF, dan label CRF/CQ tidak berubah.

### 2.4 FolderPicker (shared)

`Input` diberi `flex="1" minW="0"` dan `IconButton` `flexShrink={0}` agar tombol folder tetap 36-40px dan input menyusut rapi (lihat juga styling 36px via CSS halaman).

## 3. Copy Minimal

Semua teks di `src/lang/en/manage.json` untuk `encode_batch` diringkas, antara lain:

- `Input`, `Output`, `Subfolders`, `Extensions`, `Scan`, `Start All`
- `Auto-encode`, `Enabled`, `Paused`, `Last scan`, `Next scan`
- `Save`, `Scan now`, `Jobs`, `Clear`, `Retry`, `Delete`
- `Waiting`, `Ready`, `Queued`, `Done`, `Rejected`, `Show all ({{count}})`, `Less`
- `Codec`, `Encoder`, `CRF`, `CQ`, `Preset`, `Audio`, `Subtitle`, `Delete source`, badge `CPU`/`GPU`
- `Files ({{count}})`, `{{count}} selected`, `Select all`, `Clear`, `File`, `Size`, `Result`
- `Same folder: files replaced in place.`, `Enable delete source`
- `NVENC unavailable ({{reason}}). Using CPU.`

Title, deskripsi halaman, paragraf deskripsi auto-encode, dan hint kualitas CRF tidak ditampilkan.

## 4. Verifikasi

- `npx tsc -p tsconfig.json --noEmit` PASS.
- `npx eslint src/pages/manage/tasks/EncodeBatch.tsx src/components/FolderPicker.tsx --quiet` PASS.
- `JSON` valid untuk `src/lang/en/manage.json`.
- Audit browser pada 1440x1000, 820x1180, 390x844, 320x720: tidak ada overflow horizontal (`documentElement.scrollWidth == innerWidth`), tidak ada horizontal scroller; layout dua kolom aktif di desktop 1440, satu kolom di tablet/mobile; Profile 2 kolom rapi di semua ukuran; file list mobile/desktop sesuai prototype.
- Build frontend (`pnpm build`) dan binary live `/opt/openlist/openlist` diperbarui.
