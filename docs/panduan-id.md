# Panduan singkat (Bahasa Indonesia)

PixelCheck membandingkan halaman web yang sudah jadi dengan desainnya di Figma, lalu memberi daftar bagian yang meleset: warna, font, ukuran, posisi, padding, jarak antar elemen, radius sudut, dan elemen yang hilang. Hasilnya laporan HTML yang bisa langsung dikirim ke tim atau klien.

## Persiapan

1. Node.js 22.12 atau lebih baru.
2. Pasang PixelCheck dan Chromium:

   ```sh
   npm install --save-dev pixelcheck
   npx playwright install chromium
   ```

3. Buat token Figma: Figma > Settings > Security > Personal access tokens, centang scope `file_content:read`.

   ```sh
   export FIGMA_TOKEN=figd_...
   ```

   Di Windows (PowerShell): `$env:FIGMA_TOKEN="figd_..."`.

   Hindari `--token figd_...` di command line: token itu kelihatan oleh user lain di daftar proses dan tersimpan di history shell, jadi PixelCheck akan memberi peringatan. Kalau token disimpan di file, pakai `--token-stdin < token.txt`.

## Cek satu halaman

Di Figma, pilih frame-nya, klik kanan > **Copy link to selection**. Link harus berisi `node-id`.

```sh
npx pixelcheck compare --url http://localhost:3000 --figma "<link frame>"
```

Browser dibuka selebar frame (frame 1440px dicek di 1440px). Laporan ada di `pixelcheck-report/report.html`: buka di browser, klik baris masalah untuk melihat kotaknya di screenshot.

Kalau frame-nya cuma satu bagian halaman (misalnya hero atau tabel harga), arahkan ke elemen itu:

```sh
npx pixelcheck compare --url http://localhost:3000/harga --figma "<link frame>" --root "#pricing"
```

## Banyak halaman sekaligus

```sh
npx pixelcheck init
```

Isi `pixelcheck.config.json` dengan satu `check` per frame (desktop dan mobile dihitung dua check), lalu jalankan `npx pixelcheck compare`. Semua opsi ada di [configuration.md](configuration.md).

Opsi yang sama untuk semua halaman (misalnya `hide` untuk banner cookie dan admin bar WordPress) cukup ditulis sekali di `defaults`. Kalau halamannya banyak, `"concurrency": 3` (atau `-j 3`) mengecek tiga halaman sekaligus.

Kalau ada halaman yang gagal dibuka (timeout, error 502, atau file snapshot rusak), check itu ditandai **could not run** beserta alasannya, halaman lain tetap dicek, dan laporan tetap ditulis. Exit code-nya 3.

## Staging yang dikunci

- **Dikunci header/token** (Vercel preview, Cloudflare Access): `"headers": { "x-vercel-protection-bypass": "${BYPASS}" }`, atau `--header "Nama: nilai"`.
- **Muncul pop-up password browser** (basic auth dari cPanel/hosting): `"auth": { "username": "qa", "password": "${STAGING_PASSWORD}" }`.
- **Harus login lewat form** (WordPress, member area): login sekali dan simpan sesinya, lalu isi `"storageState": "auth.json"`:

  ```sh
  npx playwright codegen --save-storage=auth.json https://staging.contoh.com/wp-login.php
  ```

  File itu berisi cookie login yang masih aktif, jadi jangan di-commit ke git.

Simpan password dan token di environment variable lewat `${NAMA}`. PixelCheck tidak pernah menulisnya ke log atau laporan.

## Perintah yang membantu

- `npx pixelcheck init --url http://localhost:3000 --figma "<link frame>"`: bikin config dengan check pertama sudah terisi.
- `npx pixelcheck doctor`: cek Node, Chromium, token Figma, dan config sekaligus, lalu bilang apa yang perlu dibenahi. Jalankan ini dulu kalau baru pasang.
- `npx pixelcheck compare --dry-run`: cek config dan lihat daftar check tanpa membuka browser.
- `--only "blog-*" --skip blog-arsip`: jalankan sebagian check saja; `*` cocok dengan apa saja.
- `npx pixelcheck snapshot --all`: perbarui semua snapshot desain sekaligus.
- `--env-file .env`: baca `FIGMA_TOKEN` dan `SITE_URL` dari file `.env`.
- `--open`: buka laporan HTML di browser begitu cek selesai.
- `--browser webkit` (atau `safari`, atau `firefox`): cek semua halaman di mesin Safari atau Firefox. Pasang dulu sekali: `npx playwright install webkit`. Bisa juga per check lewat variant: `"variants": [{ "name": "safari", "browser": "webkit" }]`.
- `--watch src` (atau folder tema WordPress kamu): cek ulang otomatis tiap kali ada file yang berubah, sambil kamu ngoding. Terminal bilang berapa masalah yang baru dan berapa yang sudah beres sejak cek sebelumnya. Ctrl+C untuk berhenti.
- `npx pixelcheck cache clear`: hapus cache Figma, misalnya setelah desainer mengubah frame tapi hasilnya masih yang lama.
- `npx pixelcheck report --from a/report.json --from b/report.json`: gabungkan beberapa hasil jadi satu laporan, atau bikin ulang laporan HTML/Markdown dari `report.json` yang sudah ada.
- `--baseline laporan-lama/report.json --fail-on-new`: bandingkan dengan hasil sebelumnya; hanya masalah baru yang bikin gagal. Cocok untuk situs lama yang selisihnya belum sempat dibenahi semua.
- `--url localhost:3000` atau `--url staging.contoh.com` sudah cukup; `http://`/`https://` ditambahkan sendiri.
- Tekan Ctrl+C sekali: check yang sedang jalan diselesaikan, laporan tetap ditulis (exit code 130).

## Membaca hasil

Kalau satu properti CSS cukup untuk membetulkan sebuah masalah, laporan menyertakan deklarasinya dengan nilai dari desain, misalnya `font-size: 18px;`. Di laporan HTML ada tombol Copy CSS, dan bagian "CSS with the design's values" mengumpulkan semuanya per elemen. `--format css` menulisnya ke `fixes.css`. Cocokkan dulu dengan stylesheet kamu sebelum dipakai. Kalau layer memakai style warna atau teks dari Figma, namanya ikut disebut, jadi kamu bisa pakai token yang sama.

- **error**: beda jelas, misalnya warna dengan ΔE di atas 5, font family lain, atau teks yang hilang.
- **warning**: beda kecil yang tetap perlu dilihat, misalnya posisi meleset 3px.
- **score**: persentase layer desain yang tidak punya error atau warning.

Exit code: 0 lolos, 1 ada check yang gagal, 2 opsi atau config salah, 3 Figma atau browser bermasalah, 130 dihentikan dengan Ctrl+C.

Mau kirim daftar masalah ke klien atau PM dalam bentuk tabel? Tambahkan `csv` ke `formats`; file `issues.csv` bisa dibuka di Excel atau Google Sheets. Di laporan HTML, tombol **Copy selector** menyalin selector elemen yang bermasalah, tinggal tempel di DevTools.

## Kalau hasilnya aneh

- **Banyak "font family" beda:** font di halaman tidak ter-load (fallback ke font lain). Pastikan web font benar-benar dimuat.
- **Elemen dilaporkan hilang padahal ada:** beri atribut `data-figma="Nama Layer"` di elemen itu, atau petakan di config: `"selectors": { "Nama Layer": ".class-nya" }`. Detailnya di [matching.md](matching.md).
- **Semua posisi geser ke samping:** lebar browser beda dengan lebar frame. Samakan dengan `--viewport 1440x900`, atau pakai `root`.
- **Banner cookie atau pop-up ikut terhitung:** pakai `"hidePresets": ["cookie-banners", "chat-widgets"]` (plugin cookie umum, tombol WhatsApp, chat), tambah `"woocommerce"` untuk bar store notice dan `"popups"` untuk pop-up Elementor Pro atau Popup Maker, dan selector lain masukkan ke `hide`.
- **Admin bar WordPress atau strip pengumuman mendorong halaman ke bawah:** pakai preset `wordpress` atau `remove`, bukan `hide`, supaya ruangnya ikut hilang.
- **Tab, accordion, atau menu yang di desain terbuka:** isi `"click": ["#tab-harga"]` supaya diklik dulu sebelum dicek.
- **Frame mobile:** pakai `"mobile": true` dengan `"viewport": { "width": 390, "height": 844 }`.
- **Satu halaman punya frame desktop dan mobile:** cukup satu check dengan `"variants"`, masing-masing berisi `name`, `figma`, dan `viewport`-nya. Hasilnya jadi dua check, misalnya `home-desktop` dan `home-mobile`.
- **Ada beda yang memang disengaja:** tulis di `"accept"` check itu, misalnya `[{ "layer": "Hero Title", "kind": "letter-spacing", "reason": "sengaja" }]`. Masalahnya tetap tampil di laporan sebagai info dengan alasannya, tapi tidak bikin gagal.
- **Selisih kecil yang tidak penting tetap bikin gagal:** turunkan levelnya, misalnya `"severity": { "letter-spacing": "info" }`.
- **Error "unknown option":** ada nama opsi yang salah ketik di config; pesan error-nya menyebut nama yang benar.
- **Server staging kadang 502 atau timeout:** tambahkan `"retries": 2` di config (atau `--retries 2`), halaman yang gagal dimuat dicoba lagi.
- **Halaman lambat dan kena timeout:** naikkan `"timeout": 60000` (milidetik) di check itu atau di `defaults`.
- **Harga, tanggal, nama user selalu "beda":** masukkan nama layer-nya ke `"dynamicText"`; hanya gaya teksnya yang dibandingkan.
- **Halaman masih dikerjakan, jangan bikin gagal dulu:** tulis `"failOn": "never"` di check itu saja.
- **Satu halaman perlu toleransi lebih longgar:** isi `tolerances` atau `disabledRules` di check itu saja.
- **Laporan bilang teks "cut off":** teksnya terpotong (ellipsis, line clamp, atau overflow hidden) padahal di desain tampil utuh. Kalau di Figma memang dipotong, set text truncation di layer Figma-nya.
- **Laporan bilang halaman "scrolls sideways":** ada elemen yang lebih lebar dari layar (sering `100vw` plus margin, atau gambar lebar); selector-nya disebut di laporan.
- **Tanggal atau jam buka beda antara laptop dan CI:** tulis `"timezone": "Asia/Jakarta"` di check.
- **Script analytics atau chat bikin halaman lambat:** blokir dengan `"block": ["*googletagmanager.com*", "*.hotjar.com/*"]`.
- **Desain mode gelap atau situs dua bahasa:** pakai `"colorScheme": "dark"` atau `"locale": "id-ID"`.
- **Banyak situs dengan setelan sama:** simpan setelan bersama di satu file dan tulis `"extends": "../shared/pixelcheck.base.json"` di config tiap situs.
- **WordPress/Elementor:** lihat [wordpress.md](wordpress.md).

## Di CI tanpa token

Simpan desain sekali sebagai snapshot, commit ke repo, dan CI tidak perlu token Figma:

```sh
npx pixelcheck snapshot --figma "<link frame>" --out designs/home.json
```

Lalu di config pakai `"design": "designs/home.json"` sebagai ganti `"figma"`. Contoh workflow GitHub Actions ada di [ci.md](ci.md).
