# E2E Playwright — Aturan Wajib

> **Aturan tetap AIVISO:** setiap pekerjaan UI/UX **wajib** diuji dengan Playwright.
> UI/UX tanpa spec di folder ini dianggap **belum selesai**, walaupun `typecheck`, `lint`, dan unit test lulus.
> Sumber aturan: [`docs/RULES.md`](../docs/RULES.md) · [`AGENTS.md`](../AGENTS.md) · [`.agents/rules/agent-rules.md`](../.agents/rules/agent-rules.md).

## 1. Apa yang wajib diuji

Setiap perubahan berikut wajib punya minimal satu spec Playwright:

- halaman/route baru atau berubah;
- komponen baru atau perubahan perilaku komponen;
- layout/responsive yang berubah;
- form, validasi, submit, dialog, dropdown, tab, pagination;
- navigasi/link/redirect;
- state loading, empty, error, unauthorized, sukses;
- tema light/dark;
- teks i18n baru atau berubah.

## 2. Cakupan minimum per perubahan UI

| #   | Wajib                             | Contoh                                                 |
| --- | --------------------------------- | ------------------------------------------------------ |
| 1   | Render tanpa error konsol/runtime | `expect(errors).toEqual([])`                           |
| 2   | Interaksi utama                   | klik CTA, isi form, submit, buka/tutup dialog          |
| 3   | Satu state non-happy-path         | empty, error, unauthorized, atau validasi gagal        |
| 4   | Light & dark                      | jika komponen memakai token tema                       |
| 5   | Dua locale (`id` & `en`)          | jika teks UI berubah                                   |
| 6   | Aksesibilitas dasar               | elemen ditemukan via role/label, bisa difokus keyboard |
| 7   | Viewport mobile                   | jika layout reflow                                     |

Jika salah satu tidak relevan, tulis alasannya di komentar spec atau deskripsi PR.

## 3. Struktur & penamaan

```
e2e/
  ui/
    landing.spec.ts
  dashboard/
    publishing.spec.ts
  auth/
    login.spec.ts
```

- Nama file: `e2e/<area>/<fitur>.spec.ts` (huruf kecil, kebab-case).
- Satu spec fokus pada satu fitur/perilaku.
- Test harus independen: tidak bergantung urutan, tidak meninggalkan data.
- Gunakan fixture untuk login/seed agar tidak menduplikasi setup.

## 4. Aturan selector

Urutan prioritas:

1. `page.getByRole(...)`
2. `page.getByLabel(...)`
3. `page.getByText(...)`
4. `data-testid` — **hanya** jika tidak ada selector aksesibel yang stabil.

**Awas pre-hydration:** untuk halaman SSR yang interaksi utamanya terjadi sebelum React attach handler (mis. klik CTA setelah load), antep `await page.waitForFunction(() => document.documentElement.getAttribute('data-app-hydrated') === 'true')` sebelum klik. Contoh ada di `e2e/ui/landing.spec.ts` (marker set di `src/routes/index.tsx`).

Dilarang:

- selector class CSS (`.btn-primary`) atau struktur DOM (`div > div:nth-child(2)`);
- `page.waitForTimeout(...)` sebagai sinkronisasi;
- `test.skip` / `test.fixme` tanpa alasan tertulis + nomor issue.

Jika menambah `data-testid`, gunakan format `<area>-<elemen>`, mis. `publishing-webhook-status`.

## 5. Perintah

```bash
bunx playwright install chromium      # sekali per mesin (CI menjalankannya otomatis)
bun run test:e2e                      # semua spec (wajib lulus sebelum task selesai)
bun run test:e2e -- ui/landing.spec.ts # satu spec
bunx playwright test --ui             # mode interaktif
bunx playwright show-report           # buka report terakhir
```

E2E memakai port **3100** (`E2E_PORT` bisa dioverride) agar tidak bentrok dengan
tooling lokal di port 3000. `webServer` menyetel `SITE_URL`/`BETTER_AUTH_URL`
ke port yang sama untuk same-origin guard. Fixture `fixtures/publishing.ts`
men-seed user + sesi BetterAuth langsung ke DB (cookie ditandatangani dengan
`BETTER_AUTH_SECRET`) dan membersihkan datanya setelah tes — tidak ada auth
bypass di kode produk. `fixtures/env.ts` memuat `.env` bila env var belum ada
(CI menyediakannya sendiri).

## 6. Template spec

```ts
import { expect, test } from "@playwright/test";

test.describe("<Fitur> (UI/UX)", () => {
  test("happy path: <perilaku yang terlihat pengguna>", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/<route>");

    await expect(page.getByRole("heading", { name: /<judul>/i })).toBeVisible();
    await page.getByRole("button", { name: /<aksi>/i }).click();
    await expect(page.getByRole("status")).toHaveText(/<hasil>/i);

    expect(errors).toEqual([]);
  });

  test("state non-happy-path: <empty/error/unauthorized>", async ({ page }) => {
    await page.goto("/<route>");
    await expect(page.getByText(/<pesan state>/i)).toBeVisible();
  });

  test("mobile viewport tetap dapat dipakai", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/<route>");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
```

## 7. Checklist PR (wajib)

- [ ] Setiap perubahan UI/UX punya minimal satu spec di `e2e/`.
- [ ] Happy path + minimal satu state non-happy-path.
- [ ] Kedua locale diuji jika teks UI berubah.
- [ ] Light & dark diuji jika memakai token tema.
- [ ] Minimal satu viewport mobile diuji jika layout reflow.
- [ ] Tidak ada `test.skip` / `test.fixme` tanpa alasan + issue.
- [ ] `bun run test:e2e` exit code 0.
