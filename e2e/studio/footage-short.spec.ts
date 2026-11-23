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
      await db.videoProject.deleteMany({ where: { userId: id } });
      await db.footageAsset.deleteMany({ where: { userId: id } });
      await db.session.deleteMany({ where: { userId: id } });
      await db.user.deleteMany({ where: { id } });
    }
  },
});

test.describe("Video Studio - footage approved short", () => {
  test("mode footage menampilkan durasi dan pilihan footage approved", async ({
    page,
    adminId,
  }) => {
    expect(adminId).toContain("e2e-admin-");
    const asset = await db.footageAsset.create({
      data: {
        userId: adminId,
        title: "Clip Demo Approved",
        sourceName: "Kamera Sendiri",
        sourceUrl: "https://example.com/source",
        assetUrl: "https://example.com/clip.mp4",
        licenseType: "commercial_stock",
        sourceCategory: "licensed_stock",
        commercialUse: true,
        modificationAllowed: true,
        attributionRequired: false,
        reviewStatus: "approved",
        durationSec: 120,
        tags: JSON.stringify(["demo"]),
      },
    });

    try {
      await page.goto("/");
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-app-hydrated") === "true"
      );

      await page
        .getByRole("heading", { name: /Generator\s+Video Otomatis/i })
        .scrollIntoViewIfNeeded();
      await expect(page.getByLabel("Format video")).toBeVisible();

      await page.getByLabel("Sumber visual").click();
      await page.getByRole("option", { name: /Footage approved/i }).click();

      await expect(page.getByLabel("Durasi Short")).toBeVisible();
      await expect(page.getByText("Pilih footage approved")).toBeVisible();
      await expect(page.getByText("Clip Demo Approved")).toBeVisible();
      await expect(page.getByText("Kamera Sendiri")).toBeVisible();

      const checkbox = page.getByRole("checkbox", { name: /Clip Demo Approved/i });
      await checkbox.click();
      await expect(checkbox).toBeChecked();
    } finally {
      await db.footageAsset.delete({ where: { id: asset.id } }).catch(() => {});
    }
  });
});
