import { db } from "../../src/lib/db";
import { expect, test } from "../fixtures/session";

test.describe("Rights-aware production (M5, UI/UX)", () => {
  test("rights evidence file can be uploaded to object storage", async ({ page, signedInUser }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await page.goto("/dashboard/studio");
    await expect
      .poll(async () => {
        await page.getByRole("tab", { name: "Pustaka footage" }).click();
        return page.getByLabel("Unggah berkas bukti hak").isVisible();
      })
      .toBe(true);

    await page.getByLabel("Unggah berkas bukti hak").setInputFiles({
      name: "bukti.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("bukti hak"),
    });
    await expect(page.getByText(/Jenis berkas tidak didukung/)).toBeVisible();

    await page.getByLabel("Unggah berkas bukti hak").setInputFiles({
      name: "bukti.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
        "base64"
      ),
    });
    await expect
      .poll(async () =>
        (await page.getByLabel("URL bukti lisensi").inputValue()).startsWith(
          "/api/rights-evidence?key="
        )
      )
      .toBe(true);
  });

  test("footage form stores provenance, restrictions and expiry", async ({
    page,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");

    await page.goto("/dashboard/studio");
    await expect
      .poll(async () => {
        await page.getByRole("tab", { name: "Pustaka footage" }).click();
        return page.getByText("Kategori sumber").isVisible();
      })
      .toBe(true);

    await expect(page.getByText(/Aset baru menunggu review/)).toBeVisible();
    await expect(page.getByText("Kategori sumber")).toBeVisible();
    await expect(page.getByText("Pembatasan penggunaan")).toBeVisible();
    await expect(page.getByText("Berlaku sampai")).toBeVisible();

    await expect
      .poll(async () => {
        await page.getByLabel("Nama footage").fill("Stock clip A");
        return page.getByRole("button", { name: "Daftarkan footage" }).isEnabled();
      })
      .toBe(true);

    await page.getByLabel("Sumber / pemegang hak").fill("Stock Provider");
    await page.getByLabel("URL halaman sumber").fill("https://provider.test/clip");
    await page.getByLabel("Asset URL").fill("https://provider.test/clip.mp4");
    await page.getByLabel("URL bukti lisensi").fill("https://provider.test/license");
    await page.getByRole("button", { name: "Daftarkan footage" }).click();

    await expect(page.getByText("Stock clip A")).toBeVisible();
    await expect(page.getByText("pending")).toBeVisible();
  });

  test("OWNER can only approve footage with license evidence", async ({ page, signedInUser }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    await db.user.update({
      where: { id: signedInUser.userId },
      data: { role: "OWNER" },
    });

    await page.goto("/dashboard/studio");
    const status = await page.evaluate(async () => {
      const response = await fetch("/api/studio?resource=footage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Approved clip",
          sourceName: "Provider",
          sourceCategory: "licensed_stock",
          sourceUrl: "https://provider.test/source",
          assetUrl: "https://provider.test/asset.mp4",
          licenseType: "commercial_stock",
          commercialUse: true,
          rightsEvidenceUrl: "https://provider.test/license",
        }),
      });
      return response.status;
    });
    expect(status).toBe(201);

    await expect
      .poll(async () => {
        await page.getByRole("tab", { name: "Pustaka footage" }).click();
        return page.getByText("Antrean review admin").isVisible();
      })
      .toBe(true);
    await expect(page.getByText("Approved clip").first()).toBeVisible();

    await page.getByRole("button", { name: "Setujui" }).first().click();

    await expect(page.getByText("approved").first()).toBeVisible();
  });

  test("TTS provider and voice are selectable in the frontend", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(
      () => document.documentElement.getAttribute("data-app-hydrated") === "true"
    );

    await expect(page.getByLabel("Provider suara")).toBeVisible();
    await expect(page.getByLabel("Voice")).toBeVisible();

    await page.getByLabel("Provider suara").click();
    await page.getByRole("option", { name: "cartesia" }).click();
    await expect(page.getByLabel("Voice")).toContainText("Cartesia · Indonesian Female");

    await page.getByLabel("Provider suara").click();
    await page.getByRole("option", { name: "camb" }).click();
    await expect(page.getByLabel("Voice")).toContainText("Camb AI · Mars (Indonesia)");

    await page.getByLabel("Provider suara").click();
    await page.getByRole("option", { name: "inworld" }).click();
    await expect(page.getByLabel("Voice")).toContainText("Inworld · Ashley");

    await page.getByLabel("Provider suara").click();
    await page.getByRole("option", { name: "chatterbox" }).click();
    await expect(page.getByLabel("Voice")).toContainText("Chatterbox · Bahasa Indonesia");

    await page.getByLabel("Voice").click();
    await expect(page.getByRole("option")).toHaveCount(1);
    await page.keyboard.press("Escape");
  });

  test("approved footage can be linked to a video project", async ({ page, signedInUser }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    const project = await db.videoProject.create({
      data: {
        userId: signedInUser.userId,
        topic: "M5 asset linking",
        format: "short",
        style: "cinematic",
        renderMode: "fast",
        voice: "off",
      },
    });
    const asset = await db.footageAsset.create({
      data: {
        userId: signedInUser.userId,
        title: "Approved stock clip",
        sourceName: "Provider",
        sourceCategory: "licensed_stock",
        sourceUrl: "https://provider.test/source",
        assetUrl: "https://provider.test/asset.mp4",
        licenseType: "commercial_stock",
        commercialUse: true,
        reviewStatus: "approved",
      },
    });

    try {
      await page.goto("/");
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-app-hydrated") === "true"
      );
      await expect(page.getByRole("button", { name: "Lihat M5 asset linking" })).toBeVisible({
        timeout: 10_000,
      });
      await page.getByRole("button", { name: "Lihat M5 asset linking" }).click();
      await expect(page.getByText("Aset dengan hak terverifikasi")).toBeVisible({
        timeout: 10_000,
      });
      await page.getByRole("checkbox", { name: /Approved stock clip/ }).check();
      await page.getByRole("button", { name: "Simpan tautan aset" }).click();
      await expect(page.getByText("Tautan aset hak tersimpan.", { exact: true })).toBeVisible();

      const stored = await db.videoProject.findUniqueOrThrow({
        where: { id: project.id },
      });
      expect(JSON.parse(stored.footageAssetIds)).toContain(asset.id);
    } finally {
      await db.videoProject.delete({ where: { id: project.id } });
      await db.footageAsset.delete({ where: { id: asset.id } });
    }
  });

  test("video studio shows quality gate result instead of silent done", async ({
    page,
    signedInUser,
  }) => {
    expect(signedInUser.userId).toContain("e2e-intelligence-");
    const project = await db.videoProject.create({
      data: {
        userId: signedInUser.userId,
        topic: "M5 quality gate",
        format: "short",
        style: "cinematic",
        renderMode: "fast",
        voice: "off",
        status: "done",
        qualityStatus: "needs_review",
        stageDetail: "perlu tinjauan hak/kualitas",
      },
    });

    try {
      await page.goto("/");
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-app-hydrated") === "true"
      );
      await expect(page.getByText("Perlu tinjauan hak/kualitas")).toBeVisible({
        timeout: 10_000,
      });
      await expect(page.getByText(project.topic)).toBeVisible();
    } finally {
      await db.videoProject.delete({ where: { id: project.id } });
    }
  });
});
