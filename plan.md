# PixelCheck — Rencana

PixelCheck membandingkan halaman web yang sudah live dengan desainnya di Figma,
lalu menandai bagian yang meleset: jarak (spacing), warna, font, ukuran, posisi,
radius sudut, dan elemen yang hilang. Hasilnya laporan HTML yang bisa dibuka di
browser, plus JSON/Markdown/JUnit untuk CI.

Target pemakai: developer dan desainer web di agency yang setiap hari mengubah
desain Figma jadi halaman WordPress/Elementor, Laravel/Blade, Statamic, atau
Tailwind, dan perlu cara cepat buat QA "sudah pixel perfect belum?".

## Masalah yang diselesaikan

- QA manual (bolak-balik buka Figma dan DevTools) lama dan gampang kelewatan.
- Selisih kecil seperti `#1F2937` vs `#1E293B`, `16px` vs `15px`, atau
  `line-height` yang beda baru ketahuan setelah klien komplain.
- Tidak ada catatan objektif yang bisa dikirim ke tim atau klien.

## Stack

| Bagian | Pilihan | Alasan |
| --- | --- | --- |
| Bahasa | TypeScript (Node.js 20+) | Satu bahasa untuk CLI, skrip di browser, dan laporan. |
| Ambil halaman live | Playwright (Chromium) | Render asli, bisa atur viewport, tunggu font, sembunyikan elemen. |
| Ambil desain | Figma REST API (`/v1/files/:key/nodes`, `/v1/images/:key`) | Resmi, cukup pakai personal access token. |
| Diff visual | `pixelmatch` + `pngjs` | Ringan, tanpa dependency native. |
| Tes | Vitest | Cepat, dukung TypeScript langsung. |
| CI | GitHub Actions | Typecheck, unit test di 3 OS, e2e dengan Chromium. |

Parser argumen CLI memakai `node:util` `parseArgs` bawaan Node, jadi tidak
menambah dependency.

## Alur kerja

1. **Desain** — ambil node frame dari Figma (atau dari snapshot JSON yang
   disimpan), normalisasi jadi `DesignNode`: kotak relatif ke frame, warna fill,
   gaya teks, auto-layout (padding, gap), radius.
2. **Halaman** — buka URL di Chromium dengan lebar viewport sama dengan lebar
   frame, tunggu font dan gambar, ambil screenshot full page dan daftar elemen
   terlihat beserta computed style.
3. **Pencocokan** — pasangkan node desain dengan elemen DOM: teks dicocokkan
   dari isi teks, sisanya dari posisi (IoU) dan ukuran. Bisa dipaksa lewat
   atribut `data-figma="Nama Layer"` atau peta selector di config.
4. **Perbandingan** — aturan terpisah per jenis: warna (CIEDE2000 ΔE), font
   family/size/weight/line-height/letter-spacing, posisi, ukuran, spacing antar
   saudara, padding, radius, elemen hilang.
5. **Diff visual** — gambar frame dari Figma dibandingkan dengan screenshot
   halaman, hasilnya heatmap.
6. **Laporan** — HTML (satu file, gambar di-embed), JSON, Markdown (buat
   komentar PR), JUnit (buat CI), dan ringkasan di terminal. Exit code bukan nol
   kalau ada masalah di atas batas `--fail-on`.

## Struktur folder

```
src/
  cli/        parser argumen, perintah compare/snapshot/init
  config/     muat dan gabungkan config
  run/        orkestrasi: muat desain, capture, bandingkan, susun laporan
  util/       warna, geometri, teks, unit
  figma/      URL, client REST, normalisasi node, cache, snapshot
  capture/    Playwright, skrip ekstraksi DOM
  match/      pencocokan desain ↔ DOM
  compare/    aturan perbandingan, engine, diff visual
  report/     HTML, JSON, Markdown, JUnit, console
test/         unit test + fixture
docs/         dokumentasi (config, pencocokan, CI, WordPress, panduan ID)
examples/     contoh config, workflow GitHub Actions, pemakaian API
scripts/      demo tanpa akun Figma (`npm run demo`)
```

## Toleransi bawaan

| Cek | Warning | Error |
| --- | --- | --- |
| Warna (ΔE2000) | > 2 | > 5 |
| Posisi | > 2px | > 8px |
| Ukuran | > 2px | > 8px |
| Font size | > 0px | > 2px |
| Line height | > 1px | > 4px |
| Spacing/padding | > 2px | > 6px |
| Radius | > 1px | > 4px |

Semua bisa diubah lewat `pixelcheck.config.json`.

## Tahapan

Semua tahap di bawah sudah selesai untuk versi 0.1.0.

1. ✅ Fondasi: lisensi, rencana, tooling, utilitas warna/geometri/teks + tes.
2. ✅ Lapisan Figma: parser URL, client dengan retry, normalisasi, cache, snapshot (PR #1).
3. ✅ Lapisan capture: Playwright, ekstraksi DOM, opsi tunggu dan sembunyikan (PR #2).
4. ✅ Pencocokan desain ↔ DOM (PR #2).
5. ✅ Aturan perbandingan dan engine (PR #3).
6. ✅ Diff visual (PR #4).
7. ✅ Laporan HTML, JSON, Markdown, JUnit, terminal (PR #4).
8. ✅ CLI, config, opsi `root` untuk satu bagian halaman (PR #5).
9. ✅ CI, e2e, dokumentasi, contoh, demo (PR #5 dan #6).

## Berikutnya

- Cek beberapa breakpoint dalam satu check (satu URL, beberapa frame).
- Baca Figma variables/styles supaya laporan menyebut nama token
  (`color/primary/600`), bukan cuma hex.
- Mode watch untuk dev server: cek ulang otomatis setiap file disimpan.

## Batasan yang disadari

- Butuh token Figma pribadi (`FIGMA_TOKEN`) untuk mengambil desain langsung.
  Tanpa token, pakai snapshot JSON yang sudah diekspor.
- Pencocokan otomatis paling akurat untuk teks. Untuk elemen non-teks yang
  mirip-mirip, pakai `data-figma` atau peta selector.
- Font yang tidak ter-load di halaman akan dilaporkan sebagai beda font family,
  memang itu yang diharapkan.
