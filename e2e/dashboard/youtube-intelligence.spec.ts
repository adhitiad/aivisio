import { E2E_BASE_URL } from "../fixtures/config";
import { expect, test } from "../fixtures/session";
import { readFileSync } from "node:fs";

const messages = JSON.parse(readFileSync("messages/id.json", "utf8")) as {
  dashboard: { marketResearch: { markets: Record<string, string> } };
};

test.describe("YouTube Intelligence Engine (M2, UI/UX)", () => {
  test("analytics page renders OAuth consent state without runtime errors", async ({
    page,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/dashboard/analytics");

    await expect(page.getByRole("heading", { name: "Analytics Channel YouTube" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hubungkan channel YouTube" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Hubungkan dengan Google" })).toBeVisible();
    await expect(page.getByText("Melihat channel YouTube yang Anda kelola")).toBeVisible();
    await expect(
      page.getByText("Membaca views, waktu tonton, durasi tonton, dan perubahan subscriber")
    ).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("analytics page surfaces a channel-load failure as an alert", async ({
    page,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await page.route("**/api/youtube/channels**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Gagal memuat daftar channel." }),
      })
    );

    await page.goto("/dashboard/analytics");

    await expect(
      page.getByRole("alert").filter({ hasText: "Gagal memuat daftar channel." })
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Analytics Channel YouTube" })).toBeVisible();
  });

  test("research page lists all ten supported SEA markets and denies search-volume claims", async ({
    page,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await page.goto("/dashboard/research");

    await expect(
      page.getByRole("heading", { name: "Riset Pasar YouTube Asia Tenggara" })
    ).toBeVisible();
    await expect(page.getByLabel("Niche atau kata kunci")).toBeVisible();
    await expect(page.getByLabel("Pasar")).toBeVisible();
    await expect(page.locator("#market-select")).toBeVisible();
    expect(Object.keys(messages.dashboard.marketResearch.markets)).toHaveLength(10);
    await expect(page.getByRole("button", { name: "Cari peluang" })).toBeVisible();
    await expect(page.getByText(/bukan volume pencarian keyword/)).toBeVisible();
  });

  test("research page reports a missing Data API key without fake numbers", async ({
    page,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await page.route("**/api/youtube/market/search**", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "YOUTUBE_DATA_API_KEY belum dikonfigurasi pada server.",
          code: "YOUTUBE_API_NOT_CONFIGURED",
        }),
      })
    );

    await page.goto("/dashboard/research");
    // Riwayat topik dimuat dari API setelah hydration; ini marker deterministik.
    await expect(page.getByText("0/5")).toBeVisible();
    // Isi ulang sampai React ter-hydrate: sebelum itu fill hanya mengubah DOM,
    // bukan state terkontrol, sehingga tombol tetap disabled.
    await expect
      .poll(async () => {
        await page.getByLabel("Niche atau kata kunci").fill("review hp murah");
        return page.getByRole("button", { name: "Cari peluang" }).isEnabled();
      })
      .toBe(true);
    await page.getByRole("button", { name: "Cari peluang" }).click();

    await expect(page.getByRole("alert")).toHaveText(
      /YOUTUBE_DATA_API_KEY belum dikonfigurasi di server/
    );
  });

  test("English locale translates analytics and research copy", async ({
    page,
    context,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: E2E_BASE_URL }]);

    await page.goto("/dashboard/analytics");
    await expect(page.getByRole("heading", { name: "YouTube Channel Analytics" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Connect with Google" })).toBeVisible();

    await page.goto("/dashboard/research");
    await expect(
      page.getByRole("heading", {
        name: "Southeast Asia YouTube Market Research",
      })
    ).toBeVisible();
    await expect(page.getByText(/not keyword search volume/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Find opportunities" })).toBeVisible();
  });

  test("light and dark themes keep intelligence pages readable", async ({ page, signedInUser }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await page.addInitScript(() => {
      try {
        const preferred = localStorage.getItem("e2e-theme") ?? "light";
        localStorage.setItem("theme", preferred);
      } catch {
        // about:blank tidak punya localStorage.
      }
    });

    await page.goto("/dashboard/research");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/light/);

    await page.evaluate(() => localStorage.setItem("e2e-theme", "dark"));
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("mobile viewport keeps research controls usable", async ({ page, signedInUser }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard/research");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByLabel("Niche atau kata kunci")).toBeVisible();
    await expect(page.getByRole("button", { name: "Cari peluang" })).toBeVisible();
  });
});
