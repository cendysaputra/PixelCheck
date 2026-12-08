# Panduan singkat (Bahasa Indonesia)

PixelCheck membandingkan halaman web yang sudah jadi dengan desainnya di Figma, lalu memberi daftar bagian yang meleset: warna, font, ukuran, posisi, padding, jarak antar elemen, radius sudut, dan elemen yang hilang. Hasilnya laporan HTML yang bisa langsung dikirim ke tim atau klien.

## Persiapan

1. Node.js 20 atau lebih baru.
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

## Membaca hasil

- **error**: beda jelas, misalnya warna dengan ΔE di atas 5, font family lain, atau teks yang hilang.
- **warning**: beda kecil yang tetap perlu dilihat, misalnya posisi meleset 3px.
- **score**: persentase layer desain yang tidak punya error atau warning.

Exit code: 0 lolos, 1 ada check yang gagal, 2 opsi atau config salah, 3 Figma atau browser bermasalah.

## Kalau hasilnya aneh

- **Banyak "font family" beda:** font di halaman tidak ter-load (fallback ke font lain). Pastikan web font benar-benar dimuat.
- **Elemen dilaporkan hilang padahal ada:** beri atribut `data-figma="Nama Layer"` di elemen itu, atau petakan di config: `"selectors": { "Nama Layer": ".class-nya" }`. Detailnya di [matching.md](matching.md).
- **Semua posisi geser ke samping:** lebar browser beda dengan lebar frame. Samakan dengan `--viewport 1440x900`, atau pakai `root`.
- **Banner cookie atau pop-up ikut terhitung:** masukkan selector-nya ke `hide`.
- **WordPress/Elementor:** lihat [wordpress.md](wordpress.md).

## Di CI tanpa token

Simpan desain sekali sebagai snapshot, commit ke repo, dan CI tidak perlu token Figma:

```sh
npx pixelcheck snapshot --figma "<link frame>" --out designs/home.json
```

Lalu di config pakai `"design": "designs/home.json"` sebagai ganti `"figma"`. Contoh workflow GitHub Actions ada di [ci.md](ci.md).
