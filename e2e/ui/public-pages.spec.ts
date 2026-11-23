import { expect, test } from "@playwright/test";
import { E2E_BASE_URL } from "../fixtures/config";

test.describe("Public pages (UI/UX)", () => {
  test("about page renders the editorial header and contact block", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/about");

    await expect(page.getByRole("heading", { level: 1, name: /Tentang AIVISO/i })).toBeVisible();
    await expect(page.getByRole("main")).toContainText(/Studio pertumbuhan YouTube/i);

    expect(errors).toEqual([]);
  });

  test("contact page exposes labelled fields and a submit action", async ({ page }) => {
    await page.goto("/contact");

    await expect(page.getByRole("heading", { level: 1, name: /Hubungi Kami/i })).toBeVisible();
    await expect(page.getByLabel("Nama", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Pesan", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Kirim Pesan/i })).toBeVisible();
  });

  test("legal pages share the same shell", async ({ page }) => {
    for (const path of ["/tos", "/privacy", "/policy"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("main")).toContainText(/Terakhir diperbarui/i);
      await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
    }
  });

  test("sign-in page keeps the passwordless explanation", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("main")).toContainText(/Tanpa kata sandi|No password/i);
  });

  test("English locale covers about and contact", async ({ page, context }) => {
    await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: E2E_BASE_URL }]);

    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1, name: /About AIVISO/i })).toBeVisible();

    await page.goto("/contact");
    await expect(page.getByRole("heading", { level: 1, name: /Contact Us/i })).toBeVisible();
    await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  });

  test("legal page remains readable in dark mode", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(
      () => document.documentElement.getAttribute("data-app-hydrated") === "true"
    );

    await page.getByRole("button", { name: /Ganti tema|Toggle theme/i }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.goto("/privacy");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const scheme = await page.evaluate(() => getComputedStyle(document.body).colorScheme);
    expect(scheme).toBe("dark");
  });
});
