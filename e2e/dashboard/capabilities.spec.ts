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
    const id = `e2e-cap-${randomUUID().slice(0, 12)}`;
    const token = randomUUID();
    await db.user.create({
      data: { id, name: "Cap Admin", email: `${id}@example.test`, role: "OWNER" },
    });
    await db.session.create({
      data: { token, userId: id, expiresAt: new Date(Date.now() + 3600000) },
    });
    const sig = await makeSignature(token, secret);
    await context.addCookies([
      { name: "better-auth.session_token", value: `${token}.${sig}`, url: E2E_BASE_URL },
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

test.describe("AI Capabilities (protected)", () => {
  test("enam fungsi AI tampil di /dashboard/providers", async ({ page, adminId }) => {
    expect(adminId).toContain("e2e-cap-");
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/dashboard/providers");
    await page.waitForFunction(
      () => document.documentElement.getAttribute("data-app-hydrated") === "true"
    );
    await expect(page.getByRole("heading", { name: "Fungsi AI" })).toBeVisible();
    for (const name of [
      "Teks / Chat",
      "Vision / Gambar",
      "Image generation",
      "Video generation",
      "Text-to-speech",
      "Riset web",
    ]) {
      await expect(page.getByRole("heading", { name })).toBeVisible();
    }
    // Tidak ada pilihan Z.AI.
    await expect(page.getByText(/Z\.AI/)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("bisa pilih provider lain untuk fungsi TTS", async ({ page, adminId }) => {
    expect(adminId).toContain("e2e-cap-");
    const tts = await db.aiCapability.findUnique({ where: { capability: "tts" } });
    const original = tts
      ? { providerKey: tts.providerKey, model: tts.model, tool: tts.tool }
      : null;
    try {
      await page.goto("/dashboard/providers");
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-app-hydrated") === "true"
      );
      const section = page.locator('section[aria-label="Capability tts"]');
      await expect(section).toBeVisible();
      // Model sekarang Select: pilih "Model lainnya" lalu ketik manual.
      await section.getByRole("combobox", { name: "Model" }).click();
      await page.getByRole("option", { name: "Model lainnya (ketik manual)" }).click();
      await section.getByPlaceholder("contoh: gpt-4o-mini").fill("eleven_multilingual_v2");
      await section.getByRole("button", { name: "Simpan" }).click();
      await expect
        .poll(
          async () => (await db.aiCapability.findUnique({ where: { capability: "tts" } }))?.model
        )
        .toBe("eleven_multilingual_v2");
    } finally {
      if (original) {
        await db.aiCapability.update({
          where: { capability: "tts" },
          data: original,
        });
      }
    }
  });
});
