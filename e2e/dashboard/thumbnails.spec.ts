import { db } from "../../src/lib/db";
import { expect, test } from "../fixtures/session";

test.describe("AI Thumbnail Lab (M6, UI/UX)", () => {
  test("shows thumbnail tab with concept metadata and export action", async ({
    page,
    signedInUser,
  }) => {
    const project = await db.videoProject.create({
      data: {
        userId: signedInUser.userId,
        topic: "Belajar investasi pemula",
        title: "Belajar Investasi Pemula",
        format: "short",
        style: "cinematic",
        renderMode: "fast",
        voice: "off",
        status: "done",
      },
    });
    const experimentId = "exp-e2e-thumb-001";
    await db.thumbnailVariant.createMany({
      data: [
        {
          userId: signedInUser.userId,
          videoProjectId: project.id,
          experimentId,
          concept: "A",
          versionLabel: "v1-A-1",
          titleSuggestion: "Investasi Mulai Rp10k",
          visualHook: "Angka besar + close-up",
          rationale: "Kejelasan nilai untuk pemula",
          prompt: "bold finance thumbnail",
          aspect: "16:9",
          provider: "test-provider",
          model: "test-model",
          isSelected: true,
        },
        {
          userId: signedInUser.userId,
          videoProjectId: project.id,
          experimentId,
          concept: "B",
          versionLabel: "v1-B-2",
          titleSuggestion: "Sebelum vs Sesudah Nabung",
          visualHook: "Kontras before-after",
          rationale: "Transformasi memicu rasa penasaran",
          prompt: "bold finance thumbnail",
          aspect: "16:9",
          provider: "test-provider",
          model: "test-model",
          isSelected: false,
        },
      ],
    });

    try {
      await page.goto("/dashboard/studio");
      await expect(page.getByRole("heading", { name: "Creator Studio" })).toBeVisible();
      await expect(async () => {
        await page.getByRole("tab", { name: "Thumbnail AI" }).click();
        await expect(
          page.getByRole("combobox").filter({ hasText: "Belajar Investasi Pemula" })
        ).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 15_000 });

      await expect(page.getByRole("button", { name: "Buat 3 konsep" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Ekspor JSON" })).toBeEnabled();
      await expect(page.getByText("Investasi Mulai Rp10k")).toBeVisible();
      await expect(page.getByText("Sebelum vs Sesudah Nabung")).toBeVisible();
      await expect(page.getByText("Hook visual", { exact: false }).first()).toBeVisible();
      await expect(page.getByText("Alasan", { exact: false }).first()).toBeVisible();
      await expect(page.getByText("v1-A-1")).toBeVisible();
    } finally {
      await db.thumbnailVariant.deleteMany({ where: { videoProjectId: project.id } });
      await db.videoProject.delete({ where: { id: project.id } });
    }
  });

  test("export endpoint returns JSON attachment for owner project", async ({
    page,
    signedInUser,
  }) => {
    const project = await db.videoProject.create({
      data: {
        userId: signedInUser.userId,
        topic: "Export thumbnail test",
        title: "Export Thumbnail Test",
        format: "short",
        style: "cinematic",
        renderMode: "fast",
        voice: "off",
        status: "done",
      },
    });
    await db.thumbnailVariant.create({
      data: {
        userId: signedInUser.userId,
        videoProjectId: project.id,
        experimentId: "exp-export",
        concept: "A",
        versionLabel: "v1-A-1",
        titleSuggestion: "Judul A",
        visualHook: "Hook A",
        rationale: "Alasan A",
        prompt: "prompt",
        aspect: "16:9",
        provider: "test-provider",
        model: "test-model",
      },
    });

    try {
      await page.goto("/dashboard/studio");
      const response = await page.evaluate(async (projectId) => {
        const res = await fetch(
          `/api/studio?resource=thumbnails&projectId=${encodeURIComponent(projectId)}&export=json`
        );
        return {
          status: res.status,
          disposition: res.headers.get("content-disposition"),
          body: await res.json(),
        };
      }, project.id);
      expect(response.status).toBe(200);
      expect(response.disposition).toContain("attachment;");
      expect(response.body.projectId).toBe(project.id);
      expect(response.body.variants).toHaveLength(1);
      expect(response.body.variants[0].concept).toBe("A");
    } finally {
      await db.thumbnailVariant.deleteMany({ where: { videoProjectId: project.id } });
      await db.videoProject.delete({ where: { id: project.id } });
    }
  });

  test("thumbnail API validates ownership and mode", async ({ page, signedInUser }) => {
    const project = await db.videoProject.create({
      data: {
        userId: signedInUser.userId,
        topic: "Validation test",
        format: "short",
        style: "cinematic",
        renderMode: "fast",
        voice: "off",
        status: "draft",
      },
    });
    try {
      await page.goto("/dashboard/studio");
      const status = await page.evaluate(async (projectId) => {
        const res = await fetch("/api/studio?resource=thumbnails", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoProjectId: projectId,
            prompt: "bold cinematic thumbnail",
            mode: "three_concepts",
          }),
        });
        return res.status;
      }, project.id);
      // draft project should be rejected (only done projects allowed)
      expect(status).toBe(404);
    } finally {
      await db.videoProject.delete({ where: { id: project.id } });
    }
  });
});
