# Aturan Proyek AIVISO (berlaku untuk semua kontributor & agen AI)

## Wajib — Database

- **Semua model wajib punya `createdAt` dan `updatedAt`.** Model baru tanpa keduanya akan ditolak PR.
- **Kolom yang dipakai untuk pencarian/filter/sort wajib diberi index** (`@@index`). Contoh: `toolId`, `status`, `createdAt`, `email`, `key`.
- Gunakan Prisma sebagai satu-satunya akses DB; dilarang raw SQL kecuali `$queryRaw` yang aman (tanpa string interpolation input user).

## Wajib — Dead code

- Sebelum menghapus file/folder/import/fungsi yang tidak terpakai (unused file, folder, import; dead code), **wajib minta konfirmasi ke pemilik repo**.
  - Dijawab "ok/ya/yes/boleh/silahkan" → laksanakan.
  - Dijawab "no/tidak/jangan/gak/ngga/engga/ga boleh" → jangan.
- Jangan diam-diam menghapus scaffold/generated/contoh yang tampak "tak terpakai".

## Wajib — Commit & Push

- **Jangan commit atau push tanpa perintah eksplisit.**
  - "O/ok commit" → baru boleh commit.
  - "O/ok push" → baru boleh push.
- Pesan commit mengikuti konvensi repo; jangan sebut nama model/agen AI.

## Wajib — Keamanan (OWASP Top 10, edisi 2025)

- Autentikasi hanya via OAuth (Google & Facebook/Meta). **Dilarang** menambah password auth.
- Validasi semua input API dengan zod; Prisma untuk anti-injection.
- Header keamanan aktif (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy) — lihat `vite.config.ts` dan `src/start.ts`.
- Secret hanya di `.env` (gitignored). Jangan pernah commit kredensial.
- Endpoint admin/mutasi baru wajib lewat `adminGate()` atau `getApiSession()` (lihat `src/lib/admin-gate.ts` dan `src/lib/session.ts`).

## Wajib — Kualitas

- Sebelum mengubah kode: baca & analisis codebase terkait terlebih dahulu.
- Error/loading/404 global selalu tersedia (`app/error.tsx`, `app/loading.tsx`, `app/not-found.tsx`, `app/global-error.tsx`).
- Bahasa UI: **Indonesia (default) & Inggris** via i18next (`messages/*.json`). Teks baru wajib ditambah di kedua file.
- Tema: light & dark wajib didukung (token semantik di `globals.css`, jangan hardcode warna).

## Wajib — Konfigurasi Lingkungan (env)

- Semua akses `process.env` wajib melalui `src/lib/env.ts` (gunakan `env` atau `requireEnv()`), bukan `process.env` langsung, agar validasi & pesan kesalahan terpusat.
- `src/lib/env.ts` memuat `.env` lalu `.env.local` (override) dan melempar pesan jelas bila file tidak ada atau variabel wajib hilang.
- Jangan commit `.env` / `.env.local` (sudah di gitignore); gunakan `.env.example` sebagai template.
- **Semua elemen UI wajib memakai komponen shadcn** dari `src/component/ui/`. Dilarang memakai `<button>`, `<input>`, `<textarea>`, `<select>`, atau `<label>` mentah di komponen/route. Komponen yang belum ada di-install lewat `bunx shadcn@latest add <nama>` lalu dipakai, bukan ditulis manual.
- **Jangan menaruh `NODE_ENV` di file env.** Vite membacanya saat build; `NODE_ENV=development` membuat bundle SSR memakai `jsxDEV` dan server produksi mengembalikan 500. Set lewat proses: `bun run dev` untuk development, `NODE_ENV=production bun run build` untuk produksi.

## Wajib — Format & Penulisan Kode

- **`bun run format`** wajib dijalankan sebelum commit untuk menyelaraskan kode seluruh berkas (`bun run format` = `prettier --write .`).
- **`bun run format:check`** wajib lulus (exit 0) sebelum commit; gagal = kode harus dirformat ulang dulu (`bun run format:check` = `prettier --check .`).
- Tidak ada formatasi manual (spasi/tab) di luar aturan Prettier; konfigurasi `prettier.config.ts` adalah sumber kebenaran.

## Wajib — Status fase & bukti

- Fase **tidak** boleh ditandai "done" hanya karena roadmap, UI, atau file sudah dibuat; harus ada acceptance criteria + bukti yang diverifikasi.
- CI hijau **bukan** bukti schema produksi diterapkan, deploy berhasil, layanan eksternal live, webhook terkirim, atau live upload sukses. Pisahkan bukti **lokal/CI**, **staging**, dan **produksi**; tulis `not verified` bila belum ada bukti.
- PHASE 7 (Post-Publish Feedback Loop) hanya selesai dengan bukti end-to-end.

## Wajib — UI/UX & Playwright E2E

- **Setiap pekerjaan UI/UX wajib memiliki test Playwright** di `e2e/` dan **wajib lulus** `bun run test:e2e` sebelum task/PR dianggap selesai. Berlaku untuk: halaman baru, komponen baru, perubahan layout, form, dialog, navigasi, state (loading/empty/error/unauthorized), tema, dan teks i18n.
- UI/UX tanpa test Playwright = **belum selesai**, walaupun `typecheck`, `lint`, dan unit test lulus.
- Cakupan minimum per perubahan UI:
  1. Render tanpa error konsol/runtime.
  2. Interaksi utama (klik, isi form, submit, buka/tutup dialog, navigasi).
  3. Minimal satu state non-happy-path yang relevan (empty/error/unauthorized/validasi).
  4. Light **dan** dark theme bila komponen memakai token tema.
  5. Kedua locale (`id` & `en`) bila teks UI berubah.
  6. Aksesibilitas dasar: elemen dapat ditemukan via role/label dan dapat difokus dengan keyboard.
  7. Minimal satu viewport mobile bila layout reflow.
- Urutan selector: `getByRole` → `getByLabel` → `getByText`; `data-testid` hanya bila tidak ada selector aksesibel yang stabil. Dilarang selector berbasis class CSS atau struktur DOM.
- Lokasi & nama file: `e2e/<area>/<fitur>.spec.ts`. Panduan lengkap + template: [`e2e/README.md`](../e2e/README.md).
- Dilarang `test.skip` / `test.fixme` tanpa alasan tertulis dan nomor issue yang dirujuk.
- CI menjalankan `bun run test:e2e`; PR yang tidak memenuhi cakupan UI akan gagal.

## Wajib — Ikon & Logo

- Ikon: pakai lucide-react (satu library dengan katalog iconstack.io). Jika menambah ikon baru, cek dulu ketersediaannya di iconstack.io (`library=lucide`).
- Jika logo belum diisi di Pengaturan, tampil fallback bawaan (`SiteLogo` di `src/component/brand/site-logo.tsx`).
