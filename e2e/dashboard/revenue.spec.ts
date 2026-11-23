import { E2E_BASE_URL } from "../fixtures/config";
import { expect, test } from "../fixtures/session";

const CHANNELS = {
  connected: true,
  connectionStatus: "connected",
  googleEmail: "creator@example.test",
  hasAnalyticsAccess: true,
  hasMonetaryAccess: false,
  channels: [{ id: "11111111-1111-4111-8111-111111111111", title: "E2E Channel" }],
};

function report(revenueStatus: "actual" | "not_available" | "scope_missing") {
  const hasRevenue = revenueStatus === "actual";
  return {
    channel: CHANNELS.channels[0],
    startDate: "2026-10-20",
    endDate: "2026-11-19",
    observedAt: new Date().toISOString(),
    revenueStatus,
    actual: {
      views: "12000",
      estimatedRevenue: hasRevenue ? 240000 : null,
      estimatedAdRevenue: hasRevenue ? 200000 : null,
      rpm: hasRevenue ? 20000 : null,
      adRpm: hasRevenue ? 16667 : null,
      daysWithRevenue: hasRevenue ? 30 : 0,
      watchHours: 640,
      averageViewPercentage: 42,
      dailyRows: 30,
      currencyCode: "IDR",
    },
    daily: [],
    topVideos: [],
    countries: [],
    recommendations: hasRevenue
      ? ["RPM baseline historis"]
      : ["Pendapatan belum tersedia sebagai metrik aktual."],
    limitations: ["Estimasi YouTube, bukan pembayaran final."],
  };
}

async function mockChannels(page: import("@playwright/test").Page) {
  await page.route("**/api/youtube/channels**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(CHANNELS),
    })
  );
}

test.describe("Creator Revenue Intelligence (M4, UI/UX)", () => {
  test("renders the OAuth consent state without runtime errors", async ({ page, signedInUser }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/dashboard/revenue");

    await expect(page.getByRole("heading", { name: "Revenue Optimization Engine" })).toBeVisible();
    await expect(page.getByText("Hubungkan channel YouTube terlebih dahulu.")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("unavailable monetary metrics render as em dash, never Rp 0", async ({
    page,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await mockChannels(page);
    await page.route("**/api/youtube/revenue", (route) => {
      const body = route.request().postDataJSON() as { action?: string };
      if (body.action === "sync") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(report("not_available")),
        });
      }
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        body: "{}",
      });
    });

    await page.goto("/dashboard/revenue");
    await expect(page.getByRole("button", { name: "Sinkronkan data aktual" })).toBeEnabled();
    await page.getByRole("button", { name: "Sinkronkan data aktual" }).click();

    await expect(
      page.getByText("Metrik monetisasi tidak tersedia untuk periode/channel ini")
    ).toBeVisible();
    await expect(page.getByText("N/A", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Rp 0", { exact: true })).toHaveCount(0);
  });

  test("forecast shows scenario range and a non-guarantee notice", async ({
    page,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await mockChannels(page);
    await page.route("**/api/youtube/revenue", (route) => {
      const body = route.request().postDataJSON() as { action?: string };
      if (body.action !== "forecast") {
        return route.fulfill({
          status: 400,
          contentType: "application/json",
          body: "{}",
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          forecast: {
            id: "forecast-1",
            targetRevenue: 2_000_000,
            rpm: 20_000,
            baselineDailyViews: 4_000,
            projectionDays: 30,
            projectedViews: 120_000,
            projectedRevenue: 2_400_000,
            lowerForecast: 1_920_000,
            upperForecast: 2_880_000,
            requiredViews: 100_000,
            requiredDailyViews: 3_334,
            rpmSource: "actual-channel-rpm",
            createdAt: new Date().toISOString(),
          },
          notice: "Simulasi what-if bukan pendapatan aktual atau jaminan hasil.",
        }),
      });
    });

    await page.goto("/dashboard/revenue");
    await expect(page.getByRole("button", { name: "Hitung simulasi" })).toBeEnabled();
    await page.getByRole("button", { name: "Hitung simulasi" }).click();

    await expect(page.getByRole("heading", { name: "Hasil simulasi" })).toBeVisible();
    await expect(page.getByText("Rentang skenario ±20%")).toBeVisible();
    await expect(
      page.getByText("Simulasi what-if bukan pendapatan aktual atau jaminan hasil.")
    ).toBeVisible();
  });

  test("owner can record a revenue stream with evidence and consent", async ({
    page,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");

    await page.goto("/dashboard/revenue");
    await expect(page.getByText("Pendapatan lainnya (dicatat manual)")).toBeVisible();

    await expect
      .poll(async () => {
        await page.getByLabel("Nama partner/produk/brand").fill("Affiliate Partner A");
        await page.getByLabel("Jumlah (opsional)").fill("150000");
        await page.getByLabel("URL bukti (HTTPS)").fill("https://example.test/receipt");
        await page.getByLabel("Referensi izin/consent").fill("consent-2026-11");
        return page.getByRole("button", { name: "Simpan catatan" }).isEnabled();
      })
      .toBe(true);

    await page.getByRole("button", { name: "Simpan catatan" }).click();

    await expect(page.getByText("Affiliate Partner A")).toBeVisible();
    await expect(page.getByText(/consent-2026-11/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Bukti" })).toHaveAttribute(
      "href",
      "https://example.test/receipt"
    );
  });

  test("English locale translates revenue copy", async ({ page, context, signedInUser }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: E2E_BASE_URL }]);

    await page.goto("/dashboard/revenue");

    await expect(page.getByRole("heading", { name: "Revenue Optimization Engine" })).toBeVisible();
    await expect(page.getByText("Connect a YouTube channel first.")).toBeVisible();
  });

  test("mobile viewport keeps revenue controls usable", async ({ page, signedInUser }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard/revenue");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Hubungkan channel YouTube terlebih dahulu.")).toBeVisible();
  });
});
