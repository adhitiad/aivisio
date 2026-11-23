import { expect, test, type Page } from "@playwright/test";
import { E2E_BASE_URL } from "../fixtures/config";

async function waitForHydration(page: Page) {
  await page.waitForFunction(
    () => document.documentElement.getAttribute("data-app-hydrated") === "true"
  );
}

test.describe("Landing page (UI/UX)", () => {
  test("renders hero, workflow and CTAs without runtime errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/");
    await waitForHydration(page);

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Masuk untuk mulai|Sign in to start/i })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Lihat alur kerja|See the workflow/i })
    ).toBeVisible();
    await expect(page.locator("#alur")).toBeAttached();
    await expect(page.locator("#tool")).toBeAttached();
    await expect(page.locator("#umpan-balik")).toBeAttached();

    expect(errors).toEqual([]);
  });

  test("primary CTA opens the sign-in page", async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);

    await page.getByRole("link", { name: /Masuk untuk mulai|Sign in to start/i }).click();

    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("secondary CTA scrolls to the workflow section", async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);

    await page.getByRole("button", { name: /Lihat alur kerja|See the workflow/i }).click();

    await expect(page.locator("#alur")).toBeInViewport({ ratio: 0.1 });
  });

  test("English locale renders English copy", async ({ page, context }) => {
    await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: E2E_BASE_URL }]);

    await page.goto("/");

    await expect(page.getByRole("link", { name: /Sign in to start/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /See the workflow/i })).toBeVisible();
  });

  test("mobile viewport keeps the hero usable and does not overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Masuk untuk mulai|Sign in to start/i })
    ).toBeInViewport();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("format selector changes the real render plan", async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);

    const plan = page.getByTestId("render-plan");
    await expect(plan.getByText("1:30", { exact: true })).toBeVisible();
    await expect(plan.getByText("9:16", { exact: true })).toBeVisible();
    await expect(plan.getByText("9", { exact: true })).toBeVisible();
    await expect(plan.getByText("5", { exact: true })).toBeVisible();

    await page.getByRole("tab", { name: /Panjang|Long/i }).click();

    await expect(plan.getByText("10:40", { exact: true })).toBeVisible();
    await expect(plan.getByText("16:9", { exact: true })).toBeVisible();
    await expect(plan.getByText("64", { exact: true })).toBeVisible();
  });

  test("tool index lists all seven tools", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByTestId("tool-index").getByRole("listitem")).toHaveCount(7);
  });

  test("post-publish panel shows dashes instead of invented metrics", async ({ page }) => {
    await page.goto("/");

    const panel = page.getByTestId("analytics-panel");
    await expect(panel).toContainText(
      /Menunggu channel terhubung|Waiting for a connected channel/i
    );
    await expect(panel.getByText("—", { exact: true })).toHaveCount(5);
  });

  test("warm light is the default and dark mode still works", async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);

    await expect(page.locator("html")).toHaveClass(/light/);
    const lightScheme = await page.evaluate(() => getComputedStyle(document.body).colorScheme);
    expect(lightScheme).toBe("light");

    await page.getByRole("button", { name: /Ganti tema|Toggle theme/i }).click();

    await expect(page.locator("html")).toHaveClass(/dark/);
    const darkScheme = await page.evaluate(() => getComputedStyle(document.body).colorScheme);
    expect(darkScheme).toBe("dark");
  });
});
