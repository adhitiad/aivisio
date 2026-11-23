# AIVISO — petunjuk untuk agen

Stack saat ini: **TanStack Start + React 19 + Vite 8**, autentikasi **BetterAuth**,
database **PostgreSQL** lewat **Prisma 7** (ID `uuid(7)`), i18n **i18next/react-i18next**,
UI shadcn/Tailwind 4,TanStack Query / Table / Form / DB / Store.

## Aturan penting

- Ikuti `docs/RULES.md` (skill DB, dead code, commit/push, keamanan, i18n, tema).
- Route ada di `src/routes/` (file-based TanStack Router). API route memakai
  `createFileRoute(...)({ server: { handlers: { GET/POST/... } } })`.
- Jangan import modul server (`@/lib/db`, `@/lib/auth`, `@/lib/session`, server
  functions) langsung dari komponen client — gunakan server function / loader.
- Session: `getSessionFn()` / `getApiSession()` dari BetterAuth. Proteksi halaman
  lewat `beforeLoad` di `src/routes/_protected.tsx`.
- Teks UI harus ditambahkan ke `messages/id.json` **dan** `messages/en.json`.
- Semua elemen UI wajib memakai komponen shadcn di `src/component/ui/`; dilarang `<button>`, `<input>`, `<textarea>`, `<select>`, `<label>` mentah. Tambah komponen via `bunx shadcn@latest add <nama>`.
- **Setiap UI/UX wajib diuji Playwright** di `e2e/<area>/<fitur>.spec.ts`; `bun run test:e2e` wajib lulus sebelum task dianggap selesai. Panduan: `e2e/README.md`.
- Sebelum menghapus file/fungsi yang tampak tak terpakai, minta konfirmasi dulu.

## Perintah

- `bun run dev` — dev server (port 3000).
- `bun run build` — build produksi ke `dist/` + `.output/`.
- `bun run start` — jalankan `.output/server/index.mjs`.
- `bun run typecheck` / `bun run lint`.
- `bun run format` / `bun run format:check`.
- `bun run test` (Vitest) / `bun run test:e2e` (Playwright, wajib untuk setiap perubahan UI).
- `bun run db:generate` & `bun run db:push` setelah mengubah `prisma/schema.prisma`.
- `bun run auth:generate` setelah mengubah plugin/config BetterAuth yang mengubah schema.

<!-- prettier-ignore -->
<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, or code comments work, read `antislop.md` (core) and then the skill for the task:
- UI / visual: `skills/antislop-ui/SKILL.md`
- Copy & text: `skills/antislop-copywriting/SKILL.md`
- People: `skills/antislop-human/SKILL.md`
- Mobile / responsive: `skills/antislop-layoutmobile/SKILL.md`
- Code comments: `skills/antislop-code/SKILL.md`
Before starting, ask the user when antislop applies: during the work, or after it is done.
<!-- antislop:end -->
