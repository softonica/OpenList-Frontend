# Changelog — OpenList Frontend (workspace)

Semua perubahan pada OpenList Frontend (`web/`) di workspace ini dicatat di sini.
Format mengikuti [Keep a Changelog](https://keepachangelog.com/), bahasa Indonesia.
(Melacak perubahan workspace di atas upstream `github.com/OpenListTeam/OpenList`.)

## [Unreleased]

### Fixed

- **Kegagalan chunk tidak lagi menampilkan `TypeError` mentah + preview video tidak bergantung pada decoder opsional** — handler `vite:preloadError` tetap reload otomatis sekali per 10 detik (`shouldReloadChunkError`), dan bila kegagalan berulang dalam jendela tersebut ErrorBoundary root maupun preview (`File.tsx`) menampilkan pesan jelas + tombol **Retry** untuk error dynamic import/chunk (`isChunkLoadError`, `ChunkErrorFallback`). Import opsional mediabunny dibungkus `withOptionalChunkImport` agar kegagalannya tidak memicu reload global dan langsung memakai fallback native. `src/pages/home/previews/video.tsx` tidak lagi mengimpor statis `artplayer-proxy-mediabunny`, `AudioPatch`, `Prefetcher`, maupun `@mediabunny/ac3`; modul mediabunny di-import dinamis hanya saat mode `full`/`audio_only`, dan `AudioPatch` dimuat sebelum `Artplayer` dibuat sehingga handler `ready`/`ended`/`error` tidak terlewat. Implementasi: `src/app/chunkError.ts`, `src/app/chunkError.test.ts`, `src/app/ChunkErrorFallback.tsx`, `src/main.tsx`, `src/app/index.tsx`, `src/pages/home/file/File.tsx`, `src/pages/home/previews/video.tsx`, `src/lang/en/home.json`, `package.json`.

- **Temuan smoke test encode E2E (BUG-01..08 + performance/UX)** — Save watcher
  kini mempertahankan field profile lanjutan yang tidak tampil di form (server
  snapshot + merge), status server dipisah dari draft form sehingga poll/Scan
  now/Retry/Delete/Clear tidak menimpa edit belum disimpan, `Save` memuat ulang
  daftar item, dan poller watcher adaptif (3 dtk aktif/auto, 15 dtk idle/auto
  off) dengan indikator “Unsaved changes”. Encode Jobs memakai endpoint
  `scope=active`/`scope=finished` dengan pagination dan pencarian server,
  refresh single-flight/coalesced dengan reset timer, konfirmasi untuk aksi
  destruktif (Delete job/item, Delete selected, Clear finished, Cancel
  selected), kartu menampilkan error code dengan detail lengkap saat expand,
  batch submit berlabel “Queued” + tombol Jobs, retry item watcher menampilkan
  toast “Ready for retry”, dan default locale diubah ke `en` (`LOCALE_VERSION` 4) dengan fallback tanpa `console.error`. Implementasi:
  `src/pages/manage/tasks/{Encode.tsx,EncodeBatch.tsx}`,
  `src/utils/{encodeWatcher.ts,encodeJobs.ts}`, `src/app/{i18n.ts,locale.ts}`,
  `src/lang/en/{manage.json,settings.json}`, `package.json`, beserta test
  helper baru.

- **Stabilisasi hasil smoke VM `agent-1`** — `EncodeBatch` menunggu
  `loadWatcher()` selesai sebelum memulai poller (`runTick`) agar respons load
  penuh tidak dibatalkan token sequence refresh, sehingga form kembali memuat
  konfigurasi watcher tersimpan; `SwitchLanguage` tidak lagi memaksa locale
  `id` saat belum ada preferensi sehingga default `en` (`LOCALE_VERSION=4`)
  benar-benar aktif. Diverifikasi dengan smoke browser ulang di VM.

- **Tugas aktif tampil paling atas secara konsisten di semua halaman task** —
  urutan kini memakai rank status bersama (`sortActiveTasks` /
  `sortActiveMediaJobs` / `orderActiveEncodeJobIds` di `src/utils/taskOrder.ts`
  dan `src/utils/encodeFormat.ts`): job sedang berjalan (`encoding`,
  `uploading`, `downloading`, `paused`) selalu di atas job yang menunggu
  antrean (`pending`), sementara urutan di dalam rank yang sama tetap stabil.
  Berlaku untuk Tasks (Copy/Move/Decompress/Offline Download/Upload/Seed),
  Encode Jobs, dan Muxer/Demuxer Tasks. Implementasi:
  `src/utils/taskOrder.ts`, `src/utils/encodeFormat.ts`,
  `src/pages/manage/tasks/Tasks.tsx`, `Encode.tsx`, `EncodeBatch.tsx`,
  `MediaTasks.tsx`, `src/utils/taskOrder.test.ts`,
  `src/utils/encodeFormat.test.ts`.

- **Encode Jobs tetap polling saat antrean kosong** — halaman `/@manage/tasks/encode`
  sebelumnya menghentikan polling otomatis ketika respons terakhir tidak punya
  job aktif (`pending`, `downloading`, `encoding`, `paused`, `uploading`), sehingga
  job baru yang dibuat dari halaman lain (Encode Batch/watcher) tidak muncul sampai
  pengguna menekan Refresh. Sekarang halaman tetap polling 15 detik saat idle dan
  3 detik saat ada job aktif, sehingga antrian waiting yang baru dibuat muncul
  otomatis dan bisa dibatalkan sebagian lewat checkbox + `Cancel Selected` atau
  per job via tombol `Cancel`. Implementasi: `src/utils/encodeFormat.ts`,
  `src/pages/manage/tasks/Encode.tsx`, `src/utils/encodeFormat.test.ts`.

### Added

- **Tombol Retry untuk job Encode yang gagal/dibatalkan** — baris Finished di
  halaman Encode Jobs kini menampilkan tombol **Retry** (hanya status `failed`
  atau `cancelled`, dicek lewat helper `encodeRetryEligible`). Admin memanggil
  `POST /api/admin/encode/retry`, pengguna biasa memanggil
  `POST /api/fs/encode/retry`; setelah sukses daftar di-refresh sehingga job
  baru tampil di Active sebagai `pending`, sementara job lama tetap tersimpan
  sebagai riwayat. Pesan sukses/gagal memakai label i18n baru `retry`,
  `retry_failed`, `retried`. Implementasi: `src/utils/encodeFormat.ts`,
  `src/utils/encodeFormat.test.ts`, `src/pages/manage/tasks/Encode.tsx`,
  `src/lang/en/manage.json`.

- **Label form driver Nova Storage** — label bahasa Inggris untuk driver baru
  **Nova Storage** di `src/lang/en/drivers.json`: API Key, Root folder path
  (`/me` atau `/<directory ID>`), dan Remove way (opsi Delete/Trash).

- **Tool admin Muxer & Demuxer media** — halaman compose **Muxer**
  (`/@manage/tasks/muxer`, mode Manual per-track dan Batch Scan per-folder)
  dan **Demuxer** (`/@manage/tasks/demuxer`, ekstrak semua stream) untuk
  menggabungkan/memisahkan file media yang sudah ada di OpenList (Batch
  Scan dan Demuxer murni stream copy tanpa re-encode), lengkap dengan
  pemilih file media, probe stream, linimasa track (trim/delay subtitle),
  validasi server (termasuk konflik output dan video latar hitam otomatis
  untuk mux tanpa video), serta halaman tugas **Muxer Tasks** dan
  **Demuxer Tasks** (`/@manage/tasks/muxer-tasks`,
  `/@manage/tasks/demuxer-tasks`) untuk memantau antrean, membatalkan job
  aktif, dan coba ulang/hapus/bersihkan riwayat. Keempat halaman adalah
  menu admin (`role ADMIN`, backend `go`) yang hanya tampil bila setting
  `media_tools_enabled` aktif, dan rutenya dijaga guard `MustAdmin` (akses
  URL langsung oleh non-admin ditolak, termasuk perbaikan `SideMenu` agar
  item ber-role ADMIN tidak terlihat non-admin). Setting media baru
  (`media_tools_enabled`, `media_temp_path`, `media_max_concurrent`,
  `media_max_queue`, `media_max_active_jobs`, `media_job_timeout_min`,
  `media_max_input_gb`, `media_min_free_gb`, `media_max_tracks`,
  `media_max_batch_files`, `media_max_batch_groups`) tampil di
  **Settings → Encode** dengan label/tips EN/ID; fitur **nonaktif secara
  default** sampai admin mengaktifkan `media_tools_enabled`. Implementasi:
  `src/pages/manage/tasks/Muxer.tsx`, `src/pages/manage/tasks/Demuxer.tsx`,
  `src/pages/manage/tasks/MediaTasks.tsx` (+ `MuxerTasks.tsx` /
  `DemuxerTasks.tsx`), `src/pages/manage/tasks/MediaJobCard.tsx`,
  `src/pages/manage/tasks/MediaTrackTimeline.tsx`,
  `src/components/MediaFilePicker.tsx`, `src/pages/manage/sidemenu_items.tsx`,
  `src/pages/manage/SideMenu.tsx`, `src/pages/manage/routes.tsx`,
  `src/lang/en/manage.json`, `src/lang/en/settings.json` (lokasi lain
  digenerate via Crowdin; salinan lokal `src/lang/id/` diperbarui dengan
  kunci yang sama).

- **Label setting ukuran font subtitle** - key i18n `encode_default_font_size` dan tips-nya ditambahkan ke `src/lang/en/settings.json` agar setting admin baru tampil sebagai "Default subtitle font size" (bukan fallback nama key) lengkap dengan penjelasan rentang 16–96 dan nilai 0. Implementasi: `src/lang/en/settings.json`.

- **Kontrol AV1 + NVENC di Encode Batch dan warning fallback** - halaman Encode Batch kini memuat capability server dari `GET /api/fs/encode/capabilities`: opsi codec AV1 hanya muncul bila ffmpeg punya `libsvtav1`/`av1_nvenc`, opsi encoder Auto/CPU/GPU (NVENC) mengikuti allowlist admin dan hasil smoke test GPU, input kualitas berganti antara CRF (CPU) dan CQ (NVENC, default 30), serta preset menampilkan hint hasil mapping (`medium → p5`). Kartu job menampilkan encoder ter-resolve beserta penanda `(fallback)`, dan halaman Encode Jobs memunculkan satu toast warning per job saat fallback GPU ke CPU terjadi. Implementasi: `src/types/encode.ts`, `src/types/encodeWatcher.ts`, `src/pages/manage/tasks/EncodeBatch.tsx`, `src/pages/manage/tasks/EncodeJobCard.tsx`, `src/pages/manage/tasks/Encode.tsx`, `src/lang/en/manage.json`.

- **Halaman tugas Encode disamakan dengan Move + hapus daftar** - halaman Tasks → Encode Jobs kini mengikuti pola halaman Move (`TypeTasks`): seksi **Active Jobs** dan **Finished Jobs** terpisah, toolbar Refresh/Clear Finished, filter teks (regex), checkbox pilih semua + operasi massal (Cancel Selected untuk aktif, Delete Selected untuk selesai), header bisa diurutkan (status/progres), detail yang bisa di-expand per baris, dan paginator 20 item. Job selesai juga bisa dihapus satu per satu; tombol Clear Finished menghapus semua record selesai. Implementasi: `src/pages/manage/tasks/Encode.tsx`, `src/lang/en/manage.json`.

- **Auto-encode (watcher) di halaman Encode Batch** - folder input/output, ekstensi, recursive, dan profil kini dimuat dari dan disimpan ke server (bukan hanya state browser) lewat toggle **Auto-encode** atau tombol simpan; panel status watcher menampilkan keadaan aktif/pause beserta alasannya, waktu scan terakhir/berikutnya, jumlah file per status (waiting/ready/queued/done/rejected), dan pesan error terakhir; ada tombol pindai watcher sekarang serta daftar item watcher terbaru dengan status job terkait dan tombol coba lagi untuk file yang ditolak. Alur manual Scan/Start tidak berubah, dan proses otomatis berjalan di server walau halaman ditutup. Implementasi: `src/types/encodeWatcher.ts`, `src/utils/request_encode_watcher.ts`, `src/pages/manage/tasks/EncodeBatch.tsx`, `src/lang/en/manage.json` (lokasi lain digenerate via Crowdin).

- **Kartu film-strip job encode aktif + pause/resume** — halaman Tasks → Encode
  kini menampilkan job aktif sebagai kartu film-strip independen dengan varian
  `encoding`/`waiting`/`paused`/`uploading`, ringkasan slot `x/y slot`, banner
  paused (“… tugas dijeda menahan slot …”), metrik media (progres, frame,
  fps/ETA, ukuran, hemat ruang), status paused “Menahan slot”, serta aksi
  pause/resume satuan maupun bulk. Kartu memakai ID stabil (tanpa remount atau
  reordering), dilengkapi filter/sort/paginasi, dan key i18n `encode_admin`
  EN/ID. Implementasi: `src/pages/manage/tasks/Encode.tsx`, tipe/request/store
  encode, `src/lang/{en,id}/manage.json`.

- **UI Encode Batch (user)** — halaman Tasks → Encode Batch
  (`/@manage/tasks/encode-batch`, role General) untuk memindai file video
  dalam folder (rekursif maks. kedalaman 3, maks. 500 file), memilih file, dan
  mengantrekan job encode dengan profil sederhana (codec, CRF, preset, mode
  audio/subtitle, hapus sumber). Output default-nya folder input dengan
  peringatan replace-in-place; job dipantau tiap 3 detik dan bisa dibatalkan.
  Ditambahkan komponen reusable `FolderPicker`. Implementasi:
  `src/pages/manage/tasks/EncodeBatch.tsx`, `src/components/FolderPicker.tsx`,
  `src/components/index.ts`, `src/pages/manage/sidemenu_items.tsx`,
  `src/lang/{en,id}/manage.json`.

- **Tutorial Remote Encode Worker di About** — halaman About kini berisi
  panduan deploy remote encode worker (prasyarat, secret/mode, build,
  work-dir/font, perintah manual, systemd/NSSM, firewall/TLS, verifikasi,
  troubleshooting, rotasi/revoke) dalam bahasa Indonesia dan responsif.
  Implementasi: `src/pages/manage/About.tsx`.

- **UI admin Encode** — grup setting `ENCODE` (grup 18) kini dimuat dan
  ditampilkan di halaman Settings → Encode, lengkap dengan label/tips untuk
  seluruh key `encode_*` (EN/ID) dan opsi untuk preset, tune, audio, serta
  subtitle. Ditambahkan halaman Tasks → Encode Jobs
  (`/@manage/tasks/encode`) untuk admin memantau job encode (ID, status,
  sumber, output, progres, kecepatan/ETA, error), refresh otomatis tiap 3
  detik, dan tombol batal untuk status aktif. Implementasi:
  `src/types/setting.ts`, `src/pages/manage/sidemenu_items.tsx`,
  `src/pages/manage/tasks/Encode.tsx`,
  `src/lang/{en,id}/manage.json`, `src/lang/{en,id}/settings.json`.

- **Form storage: login TeraBox via QR** — saat driver `Terabox` dipilih
  dengan field Cookie kosong (atau cookie lama kadaluarsa), klik tombol
  simpan menampilkan **popup gambar QR TeraBox** (dibaca dari error
  `need verify` driver / `qrcode_state` di addition) — tetap di halaman form.
  User scan + konfirmasi di aplikasi TeraBox, lalu klik tombol simpan lagi —
  server mem-poll status QR dan menyimpan token `ndus` ke field Cookie.
  Penyimpanan lanjutan memakai id storage hasil create (tanpa duplikat).
  Implementasi: `src/pages/manage/storages/AddOrEdit.tsx`,
  `src/types/storage.ts`, `src/lang/{en,id}/drivers.json`
  (`config.Terabox.qr_login`, `qr_login_title`).

- **Halaman Roles kini mengelola kuota per-role** — form edit Role Manager
  (`/@manage/roles/edit/:id`) menampilkan input Kuota Penyimpanan (untuk
  role General/Minimax/Pertamax) dan Bandwidth unduhan share harian (semua
  role), disimpan via API role (`/api/admin/role/update`) yang baru. Key
  setting lama `bandwidth_daily_*` / `storage_quota_*` disembunyikan dari
  halaman Settings umum karena kini dikelola di Role Manager.
- **Role dropdown dikunci untuk user sistem** — mengedit user `guest` atau
  `admin` tidak bisa lagi mengubah kolom Role, mencegah role guest bergeser
  (mis. menjadi General) yang membuat akses publik/share rusak.

### Changed

- **Fix Completed section tidak auto-refresh sehingga pagination tidak muncul saat copy banyak file** — section Completed di `Tasks.tsx` sebelumnya hanya fetch sekali saat mount (tidak polling), sehingga setelah banyak task copy selesai daftar Completed & pagination tetap stale sampai browser di-refresh. `TypeTasks` kini mengoordinasikan section Running dan Completed: Running section memanggil `onTasksChanged` saat signature id task aktif berubah (task mulai/selesai), lalu `TypeTasks` menaikkan `refreshTrigger` yang memicu Completed memuat ulang daftar (dengan antrean `pendingAutoRefresh` bila refresh sebelumnya masih berjalan). Pagination jadi muncul otomatis tanpa reload/manual refresh; manual Refresh, Details, Expand/Fold tetap berfungsi. Implementasi: `src/pages/manage/tasks/Tasks.tsx`.

- **Fix tombol Details/Expand All/Fold All macet di section Completed** — `Tasks.tsx` sebelumnya mengubah `task.local` secara in-place (`task.local.expanded = ...`, `task.local.selected = ...`) sehingga `<For>` tidak melihat item berubah dan UI tidak re-render; section Completed (tanpa polling 2 detik) jadi tidak pernah update, sementara Running hanya update setelah polling berikutnya. Diperbaiki dengan update immutable (`{ ...task, local: ... }`) untuk `getLocalSetter`, `selectAll`, dan `expandAll`. Berlaku untuk semua halaman Copy, Move, Decompress, Offline Download, Upload, Seed; Encode Jobs Details/Expand All/Fold All diverifikasi tetap berfungsi. Implementasi: `src/pages/manage/tasks/Tasks.tsx`.

- **Status task minimalis lewat warna border, tombol tanpa ikon, dan filter/sort teks saja** — status pada item task (Copy/Move/Decompress/Offline Download/Upload/Seed, Encode Jobs, Encode Batch watcher & daftar file, Muxer/Demuxer Tasks, dan hasil batch Muxer) tidak lagi memakai pill teks; status dibedakan lewat warna border card/baris (`statusBorderColor` di `taskUi.tsx`, dengan pemetaan tone: running/encoding/processing indigo, waiting/pending/paused/validating amber, downloading/uploading sky, success/done/succeeded emerald, failed/error/rejected rose, cancelled neutral). Subline/footer status di `EncodeJobCard` dan `MediaJobCard` dibuang; label status tetap tersedia lewat atribut `title` untuk aksesibilitas. Semua ikon di tombol halaman task, ikon dekoratif (ikon section title, ikon film pada kartu, ikon alert, ikon file/folder pada picker), dan `ModalCloseButton` dihapus; tombol ikon-satunya (`FolderPicker`) diganti tombol teks `Choose`; tombol urut ↑/↓ di Muxer tetap teks; `EnhancedFolderTree` tanpa ikon folder/file. Form filter/sort di Tasks, Encode Jobs, dan Media Tasks kini hanya berupa input teks: sort select, tombol arah, checkbox `Only mine`, filter status, dan opsi sort `Status` dihapus; opsi sorting internal default (tasks urut nama, Media Tasks `created_at desc`, Encode Jobs newest) dipertahankan tanpa kontrol UI. Implementasi: `src/pages/manage/tasks/taskUi.tsx`, `Task.tsx`, `Tasks.tsx`, `Encode.tsx`, `EncodeJobCard.tsx`, `EncodeBatch.tsx`, `MediaTasks.tsx`, `MediaJobCard.tsx`, `Muxer.tsx`, `Demuxer.tsx`, `src/components/FolderPicker.tsx`, `src/components/MediaFilePicker.tsx`, `src/components/EnhancedFolderTree.tsx`.

- **Layout Encode Batch mengikuti prototype + copy minimal** — halaman `/@manage/tasks/encode-batch` kini memakai layout dua card (konten utama kiri, Profile sticky kanan pada `@xl`), daftar watcher/file responsif tanpa scroll horizontal, kartu watcher dengan filter status + `Show all`, daftar file dengan checkbox/`Select all`/`Clear` (`Start All` hanya mengantrekan file terpilih), switch Auto-encode, badge CPU/GPU, dan teks minimal (title/deskripsi halaman serta paragraf panjang dihapus). `FolderPicker` diperbaiki agar input menyusut dan tombol folder tidak mengecil. Implementasi: `src/pages/manage/tasks/EncodeBatch.tsx`, `src/components/FolderPicker.tsx`, `src/lang/en/manage.json`, `docs/superpowers/specs/2026-12-17-encode-batch-responsive-design.md`.

- **Halaman task konsisten dengan Encode Batch + baris tombol scroll di mobile** — modul UI bersama `src/pages/manage/tasks/taskUi.tsx` (palet light/dark, CSS variable `--eb-*`, `TaskPage`/`TaskCard`/`TaskToolbar`/`TaskButtonRow`/`TaskSectionTitle`/`TaskPill`) dipakai lintas halaman. **Encode Jobs** dirapikan (tanpa title/deskripsi, card Active & Finished, `EncodeJobCard` berpalet sama, tabel finished `minW 1280px` diganti list card responsif, copy `encode_admin` dipendekkan, mojibake diperbaiki). **Copy, Move, Decompress, Offline Download, Upload, Seed** memakai ulang `Tasks.tsx`/`Task.tsx` yang ditulis ulang: card Running/Completed, baris task responsif (progress bar + pill status/creator), detail expand, sort select + arah, tanpa tabel `minW 1024px`, label grup singkat untuk halaman dua jenis task. **Muxer Tasks/Demuxer Tasks** ditulis ulang di `MediaTasks.tsx`/`MediaJobCard.tsx`: overview berupa pill, list history responsif menggantikan tabel `minW 1200px`, modal konfirmasi tetap. **Muxer & Demuxer** memakai `TaskPage`, palet/card/pill/ikon Tabler, form responsif; Demuxer memakai layout dua kolom (`@xl`, Output sticky kanan) dan daftar stream card responsif menggantikan tabel `minW 980px`; Muxer memakai section header/pill/panel palet. `TaskButtonRow` membuat baris tombol panjang (toolbar Running/Completed, toolbar Finished MediaTasks, toolbar Active/Finished Encode Jobs, tombol watcher Encode Batch) menjadi satu baris yang bisa di-scroll horizontal di mobile dan wrap mulai `@sm`. Copy `manage.media_tasks`, `manage.muxer`, `manage.demuxer`, `tasks.json` dipendekkan. Implementasi: `src/pages/manage/tasks/taskUi.tsx`, `Encode.tsx`, `EncodeJobCard.tsx`, `EncodeBatch.tsx`, `Task.tsx`, `Tasks.tsx`, `Copy.tsx`, `Move.tsx`, `Decompress.tsx`, `offline_download.tsx`, `Upload.tsx`, `Seed.tsx`, `MediaTasks.tsx`, `MediaJobCard.tsx`, `Muxer.tsx`, `Demuxer.tsx`, `MediaTrackTimeline.tsx`, `src/lang/en/manage.json`, `src/lang/en/tasks.json`, `docs/superpowers/specs/2026-12-17-task-pages-consistency-design.md`.

- **Label setting path FFmpeg/FFprobe pindah ke Global** — key i18n `ffmpeg_path`/`ffprobe_path` (beserta tips default Linux `/usr/bin/ffmpeg` dan `/usr/bin/ffprobe`) menggantikan label `encode_ffmpeg_path`/`encode_ffprobe_path` dan `transcode_ffmpeg_path`/`transcode_ffprobe_path` yang sudah tidak dipakai, sejalan dengan penggabungan setting path ke grup Global. Implementasi: `src/lang/en/settings.json`.

- **Menu Encode Batch pindah ke menu utama + menu encode disembunyikan saat fitur nonaktif** — item **Encode Batch** kini tampil sebagai menu utama tepat setelah grup **Tasks** (route tetap `/@manage/tasks/encode-batch`), dan baik **Encode Batch** maupun **Encode Jobs** disembunyikan bila `encode_enabled` bernilai `false`. `SideMenuItemProps` mendapat predikat opsional `when?: () => boolean` yang dievaluasi di `SideMenu`. Implementasi: `src/pages/manage/sidemenu_items.tsx`, `src/pages/manage/SideMenu.tsx`.

- **Rekonsiliasi store dan guard bulk pause job encode** — daftar job encode
  direkonsiliasi per `id` (mempertahankan urutan dan state kartu), paginasi
  dipertahankan saat refresh, dan bulk pause hanya mengirim job yang benar-benar
  berstatus `encoding`; pause/resume memperbarui kartu di tempat tanpa reorder.

- **Suite test `pnpm test` diperluas untuk logika UI file manager** —
  menambahkan 6 file test baru (`drag-selection-state.test.js`,
  `history-snapshot.test.js`, `request-sequence.test.js`,
  `key-state.test.js`, `single-flight.test.js`, `key-event.test.js`, total 57
  test termasuk simulasi DOM via `jsdom`) ke script `test` di `package.json`.

- **Update upstream OpenList Frontend v4.2.4 → v4.2.9** — 98 commit upstream
  diterapkan di atas branch lokal (fast-forward ke tag `v4.2.9`, lalu mod
  lokal di-rebase di atasnya). Semua mod lokal tetap utuh: branding Gofile,
  Role Manager + kuota per-role, halaman Stats & Statistic, `DetailSidebar`,
  `utils/download.ts`, default bahasa `id`, dan tema. Dependency ikut naik
  mengikuti upstream (vite 8.3.3, prettier 3.9.10, @crowdin/cli 5.5.0,
  lint-staged 17.6.0, dst). Dua mod perlu penyesuaian agar tetap jalan di atas
  API baru:
  - `Header.tsx` — perilaku "sembunyikan menu kanan + header terpusat saat
    halaman share" dipindah ke struktur baru upstream (`props.flush`,
    `MediaSidebarTrigger`, `isMediaPage`).
  - `login/index.tsx` — desain halaman login kustom dipertahankan, lalu
    ditambahkan dua perbaikan upstream: guard `if (loading()) return` dan
    auto-submit OTP saat 6 digit terisi.
  - `settings/Common.tsx` — filter `isRoleSettingKey` digabung dengan memo
    `visible()` baru upstream (properti `keys`/`readOnlyKey`).
  - `utils/request.ts` — mod lokal dihapus karena sudah digantikan
    implementasi upstream v4.2.9 yang lebih lengkap (envelope error +
    semantik multipart).
- **Default delete policy offline download = `delete_on_upload_succeed`** —
  dialog offline download (`OfflineDownload.tsx` & `OfflineDownloadEnhanced.tsx`)
  kini memilih "Delete on upload succeed" secara default (sebelumnya
  `upload_download_stream`). Akibatnya folder temp lokal dibersihkan otomatis
  setelah file berhasil terunggah ke storage, sehingga tidak menumpuk di
  `temp_dir` (mis. `data\temp\qBittorrent\<uid>`). File tetap aman: temp
  hanya dihapus setelah upload sukses; upload gagal → file tersimpan.

### Fixed

- **Tombol Refresh Manage Storages memaksa refresh disk usage** — tombol Refresh di halaman Manage Storages kini memanggil `GET /admin/storage/list?refresh=true` sehingga angka disk usage (termasuk Terabox) langsung segar, sementara load awal tetap memakai cache. Implementasi: `src/pages/manage/storages/Storages.tsx`, `src/utils/storageList.ts`, `src/utils/storageList.test.ts`.

- **Hapus item watcher selesai dari UI** — item watcher berstatus Done/Rejected kini dapat dihapus per item maupun dibersihkan sekaligus dari panel watcher di halaman Encode Batch, dengan konfirmasi untuk clear finished dan pembaruan daftar/status setelah sukses. Implementasi: `src/utils/request_encode_watcher.ts`, `src/pages/manage/tasks/EncodeBatch.tsx`, `src/lang/en/manage.json`.

- **Self-heal tab usang saat chunk gagal dimuat** — listener `vite:preloadError` pada entry (`src/main.tsx`) memuat ulang halaman sekali (dibatasi sessionStorage, anti-loop) agar tab lama pulih setelah deploy mengganti hash chunk.

- **Perbaikan review akhir kartu encode aktif** — subbaris `encoding`/`paused`/`uploading`
  kini menampilkan resolusi sumber → target dan durasi (fallback ke frasa status
  bila metadata tidak tersedia), baris resolusi/durasi ditambahkan di Details,
  kartu `uploading` tidak lagi menampilkan Speed encoder yang basi, strip
  `paused` tetap menandai segmen aktif tanpa pulse, chip `Encoding` memakai
  accent sementara `Dijeda` tetap warning, dan ringkasan tidak lagi mengulang
  pesan kosong yang sama dengan daftar. Implementasi:
  `src/pages/manage/tasks/EncodeJobCard.tsx`, `src/pages/manage/tasks/Encode.tsx`,
  `src/lang/en/manage.json`.

- **Encode Batch tidak pernah mulai karena wajib pilih file** — tombol Start
  di `/@manage/tasks/encode-batch` hanya aktif jika ada file yang dicentang,
  sehingga setelah scan batch tidak pernah mengirim `POST /api/fs/encode`.
  Mode batch kini mengirim semua file hasil scan tanpa seleksi manual, dengan
  indikator "Menunggu slot" dan percobaan ulang otomatis (15 detik) saat server
  membalas HTTP 429 karena batas job aktif per pengguna; badge hasil per file
  juga menampilkan pesan error server. Implementasi:
  `src/pages/manage/tasks/EncodeBatch.tsx`, `src/lang/{en,id}/manage.json`.
- **Scan Encode Batch ikut mengambil file dari subfolder** — opsi rekursif
  sebelumnya aktif secara default, sehingga semua video di subfolder ikut masuk
  daftar encode. Scan sekarang hanya mengambil file langsung di folder input;
  subfolder hanya dipindai jika pengguna mencentang "Sertakan subfolder".
  Implementasi: `src/pages/manage/tasks/EncodeBatch.tsx`,
  `src/lang/{en,id}/manage.json`.
- **Stabilitas seleksi drag, klik item, dan pelepasan drag di luar viewport** —
  `drag-selection-state.ts` mengelola state drag dengan TTL 300ms dan
  listener reset otomatis pada `mouseup`, `pointercancel`, `touchend`,
  `touchcancel`, `blur`, dan `visibilitychange`, lalu dihubungkan ke
  `folder/helper.ts`, `ListItem.tsx`, `GridItem.tsx`, dan `ImageItem.tsx`.
  Melepas mouse di luar jendela browser tidak lagi membuat mode drag
  nyangkut atau mengunci klik item/navigasi.
- **Race condition navigasi folder & layar error palsu saat Back** —
  `history.ts`, `usePath.ts`, dan `store/obj.ts` kini memakai token urutan
  request (`request-sequence.ts`) agar respons fetch lama tidak menimpa
  folder aktif, mensanitasi snapshot `HistoryObj` (membersihkan `err` dan
  seleksi lama via `history-snapshot.ts`), serta membatasi cache riwayat ke
  30 entri LRU.
- **Tombol modifier nyangkut (`Shift`/`Ctrl`) & sisa seleksi mode checkbox** —
  `key-event.ts` (via helper `key-state.ts`) membersihkan daftar tombol
  tertekan saat jendela kehilangan fokus (`blur`) atau tab tersembunyi
  (`visibilitychange`), dan `toggleCheckbox()` mereset seleksi aktif saat
  mode checkbox dinyalakan.
- **Polling status job di toolbar kanan tidak menumpuk** — `Right.tsx`
  membungkus request polling dengan `createSingleFlight` (`single-flight.ts`)
  agar tidak ada request paralel tumpang tindih saat server lambat merespons.
- **Submenu context menu, drawer pengaturan lokal, search & modal lebih stabil** —
  memperbaiki submenu `context-menu.tsx` agar statis tanpa kebocoran
  reaktivitas, menonaktifkan scroll-locking bermasalah di `LocalSettings.tsx`,
  `Search.tsx`, `ModalWrapper.tsx`, `BatchRename.tsx`, serta merapikan
  `FolderTree.tsx`.
- **Perbaikan reaktivitas, cleanup effect, dan bug komponen di 9 modul** —
  pembersihan listener, memo/effect, dan perilaku UI pada `Images.tsx`,
  `Header.tsx`, `Nav.tsx`, `Download.tsx`, `DetailSidebar.tsx`, `store/obj.ts`,
  `video_box.tsx`, `audio.tsx`, dan `useTitle.ts`.

- **Popup QR login Terabox kini aktif dan memberi feedback langsung** —
  selama popup terbuka, frontend mengulang request save/poll secara
  sekuensial (satu request in-flight) sehingga konfirmasi di aplikasi
  TeraBox terdeteksi: popup menutup sendiri + toast sukses + pindah ke
  daftar storage saat login berhasil, spinner dan status "Memeriksa
  konfirmasi di app TeraBox…" tampil saat request berjalan, serta QR
  diganti otomatis (toast "QR diperbarui") saat window poll habis.
  Sebelumnya popup pasif setelah klik Add pertama, sehingga user tidak
  tahu apakah konfirmasi di ponsel berhasil. File:
  `src/pages/manage/storages/AddOrEdit.tsx`,
  `src/lang/{en,id}/drivers.json` (`qr_checking`, `qr_refreshed`).
- **`pnpm lint` kembali 0 error setelah update v4.2.9** — upstream v4.2.9
  memakai import `artplayer/types/{option,setting,events}` yang diblok oleh
  `exports` map `artplayer@5.4.0` (`moduleResolution: "bundler"`), sehingga
  `tsc --noEmit` gagal 8 error di `src/pages/home/previews/video.tsx`.
  Ditambahkan path mapping `"artplayer/types/*"` di `tsconfig.json` (pola yang
  sama dengan `@stitches/core/types/*` dan `@hope-ui/solid`).
- **Klik item file/folder tidak lagi mati setelah drag-select** — seleksi drag
  mengosongkan cache seleksi global (`selectedCache = null`), lalu setiap klik
  kiri dibuang karena `e.preventDefault()` sudah menonaktifkan link dan
  `restoreSelectionCache()` dijadikan gerbang navigasi. Akibatnya klik tidak
  bereaksi dan URL tidak berubah sampai halaman di-refresh. Kini navigasi hanya
  ditahan bila interaksi terakhir benar-benar drag (`isDragSelection`), dan klik
  biasa selalu membuka item. Berlaku untuk layout list, grid, dan image
  (termasuk klik ikon/thumbnail). File: `src/pages/home/folder/helper.ts`,
  `ListItem.tsx`, `GridItem.tsx`, `ImageItem.tsx`.
- **`tsc --noEmit` kini bersih 0 error** (sebelumnya 15 error pre-existing di
  7 file; semua fix aman untuk runtime, dua di antaranya memperbaiki bug
  nyata):
  - `src/components/MonacoEditor.tsx` & `src/pages/home/previews/text-editor.tsx`
    — import tipe monaco diganti `monaco-editor/editor/editor.api.js`;
    path lama `monaco-editor/esm/vs/editor/editor.api.js` tidak lolos
    `exports` map monaco-editor 0.56 (dobel prefix `esm/vs/`) di
    `moduleResolution: "bundler"`.
  - `src/pages/home/previews/archive.tsx` — komponen `Dynamic` di-cast ke
    `Component<any>` agar props `images`/`navigate` (diterima preview image,
    lihat `image.tsx`) lolos cek tipe; param `name` diberi tipe eksplisit.
  - `src/pages/home/Sidebar.tsx`, `toolbar/Right.tsx`, `login/index.tsx` —
    prop `align`/`justify` (bukan prop Hope UI) diganti `alignItems`/
    `justifyContent`.
  - `src/pages/home/toolbar/Right.tsx` — **bug nyata #1**: `resp.code`
    dibaca dari `AxiosResponse` padahal interceptor sudah me-return envelope
    → kini di-cast `Resp<any>`. **Bug nyata #2**: `Badge size="sm"` (prop
    tidak ada) → `fontSize="$xs"`; `transition` Motion di `VStack as={Motion.div}`
    di-cast (konflik tipe dengan prop CSS transition Hope UI).
  - `src/pages/login/index.tsx` — **bug nyata #3**: `useColorModeValue(...)`
    diteruskan sebagai fungsi (aksesor) ke `borderColor`/`color` Divider &
    Flex footer → kini dibuat const setup & dipanggil `()` (warna benar
    sekarang benar-benar diterapkan).
  - `src/pages/manage/storages/AddOrEdit.tsx` — spread `{...item}` di-cast
    `as any`; `ItemProps` adalah discriminated union per `Type` literal yang
    tak bisa dipenuhi spread `DriverItem` generik.

- **Polling daftar job encode kini berhenti saat tidak ada job aktif dan pause
  saat tab tersembunyi** — halaman Encode (`src/pages/manage/tasks/Encode.tsx`)
  tidak lagi mem-poll setiap 3 detik tanpa syarat; polling memakai endpoint
  `/api/admin/encode/jobs` untuk admin dan `/api/fs/encode/jobs` untuk pengguna
  umum, hanya berjalan bila ada job aktif dan dijeda otomatis saat tab hidden
  via `document.visibilityState`, sehingga beban server berkurang. Implementasi:
  `src/pages/manage/tasks/Encode.tsx`.

- **Item watcher Encode Batch kini refresh otomatis pada tick polling** —
  `src/pages/manage/tasks/EncodeBatch.tsx` mem-poll status item watcher
  (`GET /api/fs/encode/watcher/items`) setiap tick agar status item terbaru
  (`waiting`, `validating`, `ready`, `queued`, `done`, `rejected`) ikut
  terbarui, bukan hanya daftar job.

- **Semua daftar job encode dikonsolidasikan ke halaman Encode** — daftar
  job encode yang sebelumnya tersebar di dua halaman kini tersedia di halaman
  Encode; pengguna umum dapat melihat job miliknya sendiri dan membatalkan
  job miliknya, sedangkan kontrol admin (pause/resume, delete, clear,
  overview) tetap admin-only. Implementasi:
  `src/pages/manage/tasks/Encode.tsx`.

- **Panduan font di About diperbarui** — font hardsub default (Puritan) kini
  dibundel di dalam binary server, sehingga langkah "salin font ke folder
  fonts" sudah tidak wajib; folder fonts hanya diperlukan untuk font
  tambahan (set `encode_font_library_path`). Implementasi:
  `src/pages/manage/About.tsx`.

### Added

- **Menu Roles (Role Manager)** — halaman manage baru khusus admin di
  `/@manage/roles` untuk mengatur permission bitmask global per role
  (General/Guest/Minimax/Pertamax; backend lihat CHANGELOG server):
  - `src/pages/manage/roles/Roles.tsx` (baru) — daftar role + dot permission
    (tooltip label izin, pola sama dengan halaman Users).
  - `src/pages/manage/roles/AddOrEdit.tsx` (baru) — matrix checkbox
    permission per role + helper text union (izin role = tambahan atas izin
    individual user).
  - `src/types/role.ts` (baru) — interface `ManageRole`; di-export dari
    `src/types/index.ts`.
  - Menu + route: `sidemenu_items.tsx` (ikon `BsPersonBadgeFill`, admin-only)
    & `routes.tsx` (`/roles/edit/:id`).
  - i18n en+id: `lang/{en,id}/roles.json` (baru, diregistrasi di `entry.ts`)
    - `manage.sidemenu.roles` ("Roles"/"Peran").

- **Menu Statistic (kuota storage personal)** — menu sidebar Manage baru yang
  terlihat untuk semua user yang login (General/Admin/Minimax/Pertamax; guest
  dikecualikan):
  - `src/pages/manage/statistic/Statistic.tsx` (baru) — fetch `GET /me/storage`,
    tampilkan used/quota/available + progress bar dinamis (info/warning/danger
    berdasarkan persentase), badge "{{percent}}% used", dan label "Unlimited"
    bila kuota ≤ 0. Tombol Refresh untuk re-fetch. Memakai `getFileSize`
    shared & pola `useColorModeValue` yang sama dengan halaman Stats admin.
  - Menu ditambahkan di `src/pages/manage/sidemenu_items.tsx`
    (`role: UserRole.GENERAL`, ikon `BsHddStack`, route `/@manage/statistic`);
    route ter-register otomatis lewat `get_routes`.
  - i18n en+id: `manage.sidemenu.statistic` + block `manage.statistic.*` di
    `src/lang/{en,id}/manage.json`.

- **UI storage quota per user** — menampilkan & mengelola alokasi storage
  per user (backend lihat CHANGELOG server):
  - `src/types/user.ts` — field baru `storage_quota` & `storage_used` di
    interface `User`.
  - `src/pages/manage/users/AddOrEdit.tsx` — input number `storage_quota`
    (hanya untuk user non-guest/non-admin; `-1` = default role, `0` =
    unlimited, `>0` = bytes) + tampilan `storage_used` read-only saat edit.
  - `src/pages/manage/users/Profile.tsx` — indikator penggunaan storage:
    fetch `GET /me/storage`, progress bar (used/quota) + label
    human-readable (KB/MB/GB/TB). Tampil "Unlimited" bila quota 0.
  - i18n (en + id): label `settings.storage_quota_{general,minimax,pertamax}`
    (+tips) yang auto-render di halaman Settings group Global, serta key
    `users.{storage_quota,storage_used,storage_usage,storage_unlimited}`.

- **Helper download terautentikasi untuk admin** — `src/utils/download.ts`
  (baru) mengekspos `openDownload(url, filename)` & `authFetchHeaders()`:
  - Saat user admin login, `openDownload` melakukan `fetch` URL download dengan
    header `Authorization` lalu men-stream body langsung ke disk via
    `streamSaver` (sama seperti PackageDownload). Ini membuat server OpenList
    bisa mengidentifikasi admin dan **membebaskan dari rate-limit download**
    (`max_client_download_speed` / `max_server_download_speed`) di route `/d/`
    `/p/` `/ae/`. Browser otomatis menghapus header `Authorization` saat
    redirect cross-origin, jadi token tidak pernah bocor ke cloud pihak ketiga.
  - User non-admin: fallback ke `window.open` (navigasi/redirect native) —
    perilaku lama tidak berubah.
  - `authFetchHeaders()` dipakai code path yang sudah punya fetch-nya sendiri
    (PackageDownload ZIP).

### Changed

- **Tombol Download halaman preview** (`src/pages/home/previews/download.tsx`)
  kini memanggil `openDownload` (admin: stream terautentikasi; lainnya:
  navigasi biasa). Sebelumnya `<a href target=_blank>` yang tidak membawa token.
- **PackageDownload ZIP** (`src/pages/home/toolbar/PackageDownload.tsx`)
  menambahkan `authFetchHeaders()` ke `fetch` tiap file sehingga admin tidak
  terkena rate-limit saat unduh bertipe ZIP.

### Added

- **Sidebar detail file** di halaman single-file/share download — komponen baru
  `src/pages/home/file/DetailSidebar.tsx`:
  - Layout 2-kolom (area utama + sidebar kanan) bergaya halaman download
    mega.nz, konsisten untuk semua tipe file.
  - Section **Informasi File**: Type (dengan ikon `getIconByObj` + warna
    `getMainColor`), Size, Created, Modified.
  - Section **QR Download**: kode QR dari link unduhan saat ini
    (`currentObjLink`), scan untuk unduh via ponsel.
  - Tombol **Copy link** (`useCopyLink`) di bagian bawah sidebar.
  - Mendukung dark mode via `useColorModeValue`.
- **Layout 2-kolom** di `src/pages/home/file/File.tsx` — dibungkus `Grid`
  responsif (`@initial` 1 kolom → `@lg` `minmax(0,1fr) 300px`). Logika preview
  switcher lama dipertahankan utuh; sidebar ditambahkan tanpa mengubah perilaku
  preview yang ada.
- Kunci i18n baru di `src/lang/en/home.json`: `home.obj.type`, `home.obj.created`,
  `home.preview.file_information`, `home.preview.qr_download`,
  `home.preview.scan_to_download`.

### Added

- **Field Role di form edit user** (`src/pages/manage/users/AddOrEdit.tsx`) —
  Select Role (Admin/General) ditambahkan, sehingga admin bisa mempromosikan
  user menjadi admin langsung dari UI (sebelumnya form tidak punya field Role,
  dan backend memblokir perubahan role). Bekerja sama dengan perubahan backend
  `server/handles/user.go` yang mengizinkan ubah/buat role admin.
- **Label i18n role** di `src/lang/en/users.json`: `users.roles.{admin,general,
guest}`.

### Added

- **Indikator quota bandwidth di sidebar share** — `DetailSidebar` fetch
  endpoint publik `/sq/:sid` (saat isShare) & tampilkan "Bandwidth Today:
  terpakai / limit" + progress bar (merah >90%). Hanya muncul untuk owner
  berkicap (limit > 0); owner unlimited disembunyikan. i18n
  `home.preview.{bandwidth_today,used}`.

- **Role Minimax & Pertamax** di selector Role form edit user
  (`src/pages/manage/users/AddOrEdit.tsx`) — 2 tier bandwidth baru (selain
  Admin/General). `UserRole` enum (`src/types/user.ts`) ditambah MINIMAX=3,
  PERTAMAX=4; `is_general` diubah agar minimax/pertamax dianggap "general-like"
  (melihat menu Tasks/Shares). Label i18n `users.roles.{minimax,pertamax}` di
  `src/lang/{en,id}/users.json`.

- **Halaman Admin Analytics Dashboard** (`src/pages/manage/stats/Stats.tsx`)
  - menu **Stats** di sidebar manage (admin-only): scorecards (Total Users,
    Total Shares, Active Shares, Total Accesses, Downloads/Bandwidth Today,
    Rate-Limit & Quota Hits), grafik bandwidth 14 hari (CSS bar), dan tabel Top
    Shares. Memakai 3 endpoint baru `/admin/stats/{overview,traffic,top-shares}`.
- **Label i18n** `manage.sidemenu.stats` + block `manage.stats.*` di
  `src/lang/{en,id}/manage.json`.

### Changed

- **Modal Share disederhanakan** (`src/pages/home/toolbar/Share.tsx`) — 6 form field
  dihapus karena otomatis/default:
  - **ID** → tidak lagi diinput; dikirim kosong sehingga backend auto-generate
    ID acak (perilaku bawaan `CreateSharing`).
  - **Keterangan (Remark)**, **Deskripsi (Readme)**, **Deskripsi Header (Header)**
    → dihapus, default kosong.
  - **Urutkan Berdasarkan (Order By)** & **Arah Urutan (Order Direction)** →
    dihapus, default `None` (state awal handler sudah set `OrderBy.None` /
    `OrderDirection.None`).
  - Field yang tersisa di modal: **Folder Order** (extract_folder), **Share Code**
    (pwd), **Maximum access count** (max_accessed), **Expiration time** (expires).
- **Folder Order otomatis** — field "Folder Order" (extract_folder) juga dihapus
  dari modal; default sort share diubah ke **terbaru di atas** (`order_by: Modified`,
  `order_direction: Desc`). Import tak terpakai (`Select`, `SelectOptions`,
  `MultiPathInput`) dibersihkan. Modal Share kini hanya: Share Code (pwd), Maximum
  access count (max_accessed), Expiration time (expires).

### Fixed

- **Halaman share tidak menampilkan kuota download** (`src/pages/home/file/
DetailSidebar.tsx`) — sebelumnya section "Bandwidth Hari Ini" disembunyikan
  saat owner tak ber-kuota (`limit_bytes == 0`, mis. admin / role default). Kini
  section selalu tampil di halaman share: bila ber-kuota → "X / Y" + progress
  bar; bila unlimited → "X / Tak Terbatas" tanpa bar.
- **QR Code terlalu kecil** — ukuran digeber dari `64px` → `140px` + `scale: 4`
  (gambar lebih tajam) agar mudah dipindai.

### Catatan

- Bidang metadata share (Share ID, Accessed, Expires) **belum** ditampilkan di
  sidebar karena tidak tersedia untuk pengunjung publik anonim — endpoint
  `/share/get` butuh autentikasi (`AuthNotGuest`). Bidang ini membutuhkan
  endpoint publik baru (fase backend berikutnya).
- Field **Storage/backend** sengaja tidak ditampilkan (file akan diproksikan via
  CDN, identitas backend tidak relevan untuk pengunjung).
- Terverifikasi: `tsc --noEmit` bersih untuk file yang diubah (error pre-existing
  di file lain bukan dari perubahan ini); `prettier` ter-format.
- Mockup referensi: `share-preview-mockup.html` di root workspace (HTML statis,
  12 skenario tipe file, dark mode) — disetujui sebelum dikonversi ke kode.
- **Label setting `register_default_role`** (en/id) � dropdown pilihan
  General/Minimax/Pertamax pada Settings ? Site.
- **Form registrasi di halaman login** � muncul otomatis ketika setting
  `register_enabled` aktif: field konfirmasi password, validasi minimal 6
  karakter & kecocokan password, sukses langsung masuk dengan token hasil
  registrasi. Tersedia label i18n en/id.
- **Field "Folder utama" di Role Manager** � menyetel base folder per-role;
  pengguna baru hasil registrasi otomatis mendapat sub-folder pribadi
  `<username>-<IDuser>` di dalamnya.
- **Halaman Users menampilkan izin efektif** � indikator titik izin kini
  memakai `effective_permission` (mask user OR role) sehingga konsisten
  dengan Role Manager; fallback ke mask lama bila field tak tersedia.
- **Interceptor axios mempertahankan pesan error server** � kini API
  mengembalikan status HTTP asli (non-2xx membuat axios melempar error);
  interceptor memilih code/message dari body JSON respons error sehingga
  notifikasi UI tetap menampilkan pesan server, bukan pesan generik axios.
- **Kartu Bandwidth di halaman Statistic** � menampilkan pemakaian bandwidth
  unduhan hari ini + batas harian role (progress bar, label unlimited),
  data dari `/me/storage` yang diperluas.
