import type { Page } from "@playwright/test";
import { db } from "../../src/lib/db";
import { E2E_BASE_URL } from "../fixtures/config";
import { expect, test, type PublishingOwner } from "../fixtures/publishing";

const DASHBOARD = "/dashboard/publishing";
const CHANNEL_NOTE_ID =
  "Kanal aktif: event webhook ke endpoint milik owner. Notifikasi in-app, email, SMS, dan push tidak digunakan.";
const CHANNEL_NOTE_EN =
  "Active channel: webhook events to the owner endpoint. In-app, email, SMS, and push notifications are not used.";

async function openWithData(page: Page, owner: PublishingOwner) {
  await page.goto(DASHBOARD);
  await expect(page.getByText(owner.alertTitle).first()).toBeVisible({
    timeout: 15_000,
  });
}

test.describe("YouTube publishing dashboard (UI/UX, DEC-02 webhook-only)", () => {
  test("renders worker health, webhook delivery and read-only escalation history", async ({
    page,
    owner,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(DASHBOARD);

    await expect(page.getByRole("heading", { name: "Publishing & Automation" })).toBeVisible();
    await expect(page.getByText(owner.alertTitle).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/Worker health & alerting/)).toBeVisible();
    await expect(page.getByText(CHANNEL_NOTE_ID)).toBeVisible();
    await expect(page.getByText("youtube.publishing.alert.created")).toBeVisible();
    await expect(page.getByText("Terkirim", { exact: true })).toBeVisible();
    await expect(page.getByText(/Riwayat eskalasi/)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("webhook-only channel has no in-app alert actions", async ({ page, owner }) => {
    await openWithData(page, owner);

    await expect(page.getByRole("button", { name: "Tandai diketahui" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tunda 1 jam" })).toHaveCount(0);
    await expect(page.getByText(/riwayat hanya dibaca/)).toBeVisible();
    await expect(page.getByText(owner.alertTitle).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("empty state explains missing deliveries and alert history", async ({ page, owner }) => {
    await db.youtubePublishingAlert.deleteMany({
      where: { userId: owner.userId },
    });
    await db.youtubeWebhookDelivery.deleteMany({
      where: { userId: owner.userId },
    });

    await page.goto(DASHBOARD);

    await expect(page.getByText("Belum ada pengiriman webhook.")).toBeVisible();
    await expect(page.getByText("Belum ada riwayat peringatan.")).toBeVisible();
  });

  test("failed alert history request renders an error without hiding the page", async ({
    page,
    owner,
  }) => {
    expect(owner.alertTitle).toContain("E2E Worker Alert");
    await page.route("**/api/youtube/publishing-alerts**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Gagal memuat riwayat peringatan." }),
      })
    );

    await page.goto(DASHBOARD);

    await expect(
      page.getByRole("alert").filter({ hasText: "Gagal memuat riwayat peringatan." })
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Publishing & Automation" })).toBeVisible();
  });

  test("English locale translates webhook-only and history copy", async ({
    page,
    context,
    owner,
  }) => {
    await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: E2E_BASE_URL }]);

    await page.goto(DASHBOARD);

    await expect(page.getByText(CHANNEL_NOTE_EN)).toBeVisible();
    await expect(page.getByText("Webhook Delivery")).toBeVisible();
    await expect(page.getByText("Escalation history")).toBeVisible();
    await expect(page.getByText(/read-only history/)).toBeVisible();
    await expect(page.getByText(owner.alertTitle).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("light and dark themes keep the dashboard readable", async ({ page, owner }) => {
    await page.addInitScript(() => {
      try {
        const preferred = localStorage.getItem("e2e-theme") ?? "light";
        localStorage.setItem("theme", preferred);
      } catch {
        // about:blank tidak punya localStorage; script berjalan ulang di origin aplikasi.
      }
    });

    await page.goto(DASHBOARD);
    await expect(page.getByText(owner.alertTitle).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator("html")).toHaveClass(/light/);

    await page.evaluate(() => localStorage.setItem("e2e-theme", "dark"));
    await page.reload();
    await expect(page.getByText(owner.alertTitle).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("mobile viewport keeps webhook history usable", async ({ page, owner }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWithData(page, owner);

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/Riwayat eskalasi/)).toBeVisible();
  });
});
