import { randomUUID } from "node:crypto";
import { expect, test as base } from "@playwright/test";
import { makeSignature } from "better-auth/crypto";
import { db } from "../../src/lib/db";
import { E2E_BASE_URL } from "../fixtures/config";
import "../fixtures/env";

const test = base.extend<{ adminId: string }>({
  adminId: async ({ context }, use) => {
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!secret) throw new Error("BETTER_AUTH_SECRET wajib tersedia untuk E2E.");
    const id = `e2e-admin-${randomUUID().slice(0, 12)}`;
    const token = randomUUID();
    await db.user.create({
      data: { id, name: "E2E Admin", email: `${id}@example.test`, role: "OWNER" },
    });
    await db.session.create({
      data: { token, userId: id, expiresAt: new Date(Date.now() + 60 * 60_000) },
    });
    const signature = await makeSignature(token, secret);
    await context.addCookies([
      {
        name: "better-auth.session_token",
        value: `${token}.${signature}`,
        url: E2E_BASE_URL,
      },
      { name: "NEXT_LOCALE", value: "id", url: E2E_BASE_URL },
    ]);
    try {
      await use(id);
    } finally {
      await db.session.deleteMany({ where: { userId: id } });
      await db.user.delete({ where: { id } }).catch(() => undefined);
    }
  },
});

test.describe("AI Providers (UI/UX)", () => {
  test("model bisa diubah langsung dari tabel", async ({ page, adminId }) => {
    expect(adminId).toContain("e2e-admin-");
    const original = await db.aiProvider.findUnique({
      where: { key: "nvidia" },
      select: { model: true },
    });
    try {
      await page.goto("/dashboard/providers");
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-app-hydrated") === "true"
      );
      const row = page.locator("tr").filter({ hasText: "nvidia" }).first();
      const cell = row.getByRole("button", { name: /Nama model/i });
      await expect(cell).toBeVisible();
      await cell.click();

      await row.getByRole("combobox", { name: "Nama model" }).click();
      await page.getByRole("option", { name: /Model lainnya|Other model/ }).click();
      const target = `e2e-model-${randomUUID().slice(0, 8)}`;
      await row.getByRole("textbox", { name: "Nama model" }).fill(target);
      await row.getByRole("button", { name: "Simpan" }).click();

      await expect
        .poll(async () => {
          const row = await db.aiProvider.findUnique({
            where: { key: "nvidia" },
            select: { model: true },
          });
          return row?.model;
        })
        .toBe(target);
    } finally {
      if (original) {
        await db.aiProvider.update({
          where: { key: "nvidia" },
          data: { model: original.model },
        });
      }
    }
  });

  test("NVIDIA NIM tampil dengan tiga model ID", async ({ page, adminId }) => {
    expect(adminId).toContain("e2e-admin-");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/dashboard/providers");
    await page.waitForFunction(
      () => document.documentElement.getAttribute("data-app-hydrated") === "true"
    );
    await expect(page.getByRole("heading", { name: "AI Provider" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit NVIDIA NIM" })).toBeVisible();
    await page.getByRole("button", { name: "Edit NVIDIA NIM" }).click();

    const editor = page.locator('section[aria-label="Edit NVIDIA NIM"]');
    await expect(editor).toBeVisible();
    await expect(editor.getByLabel(/Model teks/)).toHaveValue("moonshotai/kimi-k3.1-pro");
    await expect(editor.getByLabel(/Model vision/)).toHaveValue(
      "nvidia/nemotron-3.5-super-vl-120b-a12b"
    );
    await expect(editor.getByLabel(/Daftar ID model/)).toHaveValue(/stepfun-ai\/step-5-preview/);
    expect(errors).toEqual([]);
  });

  test("editor menyimpan perubahan ke DB", async ({ page, adminId }) => {
    expect(adminId).toContain("e2e-admin-");
    const original = await db.aiProvider.findUnique({
      where: { key: "nvidia" },
      select: { model: true },
    });
    try {
      await page.goto("/dashboard/providers");
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-app-hydrated") === "true"
      );
      await page.getByRole("button", { name: "Edit NVIDIA NIM" }).click();
      const editor = page.locator('section[aria-label="Edit NVIDIA NIM"]');
      await editor.getByLabel("Nama model").fill("stepfun-ai/step-5-preview");
      await editor.getByRole("button", { name: "Simpan" }).click();

      // Tunggu sampai DB benar-benar berubah (bukan sekadar state form).
      await expect
        .poll(async () => {
          const row = await db.aiProvider.findUnique({
            where: { key: "nvidia" },
            select: { model: true },
          });
          return row?.model;
        })
        .toBe("stepfun-ai/step-5-preview");
    } finally {
      if (original) {
        await db.aiProvider.update({
          where: { key: "nvidia" },
          data: { model: original.model },
        });
      }
    }
  });

  test("English locale menampilkan label editor", async ({ page, context, adminId }) => {
    expect(adminId).toContain("e2e-admin-");
    await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: E2E_BASE_URL }]);
    await page.goto("/dashboard/providers");
    await page.waitForFunction(
      () => document.documentElement.getAttribute("data-app-hydrated") === "true"
    );
    await page.getByRole("button", { name: "Edit NVIDIA NIM" }).click();
    const editor = page.locator('section[aria-label="Edit NVIDIA NIM"]');
    await expect(editor.getByLabel(/Chat model/)).toBeVisible();
    await expect(editor.getByLabel(/Vision model/)).toBeVisible();
  });
});
