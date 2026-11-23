# Aturan Operasional Agent — AIVISO

## Wajib — Batas baris kode

- Kode wajib **< 395 baris** per file.
- Jika kamu mengatakan "haus" (butuh) lebih dari itu, diizinkan **hanya dengan alasan yang jelas dan masuk akal** (mis. generated code, file konfigurasi, data statis, atau file yang memang tidak bisa dipecah tanpa merusak struktur). Alasan wajib dicantumkan di komentar/PR.

## Wajib — Setiap UI/UX wajib diuji Playwright

- Setiap perubahan UI/UX (halaman, komponen, layout, form, dialog, navigasi, state, tema, i18n) wajib disertai minimal satu spec Playwright di `e2e/` yang menguji perilaku yang terlihat pengguna.
- `test:e2e` wajib lulus. UI/UX tanpa spec Playwright dianggap **belum selesai**, walaupun typecheck/lint/unit test lulus.
- Cakupan minimum, aturan selector, penamaan file, dan checklist PR ada di `docs/RULES.md` dan `e2e/README.md`.

## Wajib — Perintah yang harus dijalankan

Sebelum menyelesaikan task, wajib hukumnya menjalankan (dan lulus) perintah berikut:

- `vitest`
- `bunx tsc --noEmit`
- `test:e2e` — wajib mencakup semua UI/UX yang berubah pada task ini
- `lint`
- `build`
