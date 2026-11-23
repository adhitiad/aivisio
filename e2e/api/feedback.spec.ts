import { randomUUID } from "node:crypto";
import { db } from "../../src/lib/db";
import { expect, test } from "../fixtures/session";

type Fixture = {
  publicationId: string;
  channelId: string;
  projectId: string;
};

async function createFixture(userId: string, tag: string): Promise<Fixture> {
  const channel = await db.youtubeChannel.create({
    data: {
      userId,
      youtubeChannelId: `feedback-${tag}-${randomUUID().slice(0, 8)}`,
      title: `Feedback ${tag}`,
    },
  });
  const project = await db.videoProject.create({
    data: {
      userId,
      topic: `Topik ${tag}`,
      format: "short",
      style: "cinematic",
      renderMode: "fast",
      voice: "off",
      status: "done",
    },
  });
  const publication = await db.youtubePublication.create({
    data: {
      userId,
      channelId: channel.id,
      videoProjectId: project.id,
      idempotencyKey: `feedback-${tag}-${randomUUID()}`,
      status: "published",
      title: `Video ${tag}`,
      youtubeVideoId: `vid-${tag}`,
      publishedAt: new Date("2026-11-01T00:00:00.000Z"),
    },
  });
  await db.youtubeVideoPerformanceSnapshot.create({
    data: {
      channelId: channel.id,
      videoId: `vid-${tag}`,
      capturedOn: new Date("2026-11-10T00:00:00.000Z"),
      views: 2000n,
      estimatedMinutesWatched: 1200,
      averageViewDuration: 36,
      averageViewPercentage: 45,
      impressions: 50000,
      impressionsCtr: 0.04,
      estimatedRevenue: 250000,
    },
  });
  return { publicationId: publication.id, channelId: channel.id, projectId: project.id };
}

async function cleanup(fixture: Fixture, userId: string) {
  await db.youtubeFeedbackInsight.deleteMany({ where: { userId } });
  await db.youtubeVideoPerformanceSnapshot.deleteMany({ where: { channelId: fixture.channelId } });
  await db.youtubePublication.delete({ where: { id: fixture.publicationId } });
  await db.videoProject.delete({ where: { id: fixture.projectId } });
  await db.youtubeChannel.delete({ where: { id: fixture.channelId } });
}

test.describe("M7 — post-publish feedback API", () => {
  test("menganalisis publikasi, menyimpan insight, lalu mengevaluasinya", async ({
    page,
    signedInUser,
  }) => {
    const fixture = await createFixture(signedInUser.userId, "owner");
    try {
      await page.goto("/dashboard");
      const created = await page.evaluate(async (publicationId) => {
        const res = await fetch("/api/youtube/feedback/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publicationId }),
        });
        return { status: res.status, body: await res.json() };
      }, fixture.publicationId);

      expect(created.status).toBe(201);
      expect(created.body.result.status).toBe("ok");
      expect(created.body.result.evaluation.status).toBe("pending");
      expect(created.body.result.metrics.views).toBe(2000);
      expect(created.body.result.metrics.impressionsCtr).toBe(0.04);
      expect(created.body.result.lineage.userId).toBe(signedInUser.userId);

      const patched = await page.evaluate(async (insightId) => {
        const res = await fetch("/api/youtube/feedback/", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ insightId, status: "evaluated" }),
        });
        return { status: res.status, body: await res.json() };
      }, created.body.insightId);
      expect(patched.status).toBe(200);
      expect(patched.body.insight.evaluationStatus).toBe("evaluated");
      expect(patched.body.insight.evaluatedAt).not.toBeNull();

      const listed = await page.evaluate(async () => {
        const res = await fetch("/api/youtube/feedback/");
        return { status: res.status, body: await res.json() };
      });
      expect(listed.status).toBe(200);
      const match = listed.body.insights.find(
        (i: { id: string }) => i.id === created.body.insightId
      );
      expect(match.evaluationStatus).toBe("evaluated");
    } finally {
      await cleanup(fixture, signedInUser.userId);
    }
  });

  test("publikasi milik user lain tidak dapat dianalisis", async ({ page, signedInUser }) => {
    const otherId = `e2e-feedback-other-${randomUUID().slice(0, 8)}`;
    await db.user.create({
      data: { id: otherId, name: "Other", email: `${otherId}@example.test` },
    });
    const foreign = await createFixture(otherId, "foreign");
    try {
      await page.goto("/dashboard");
      const result = await page.evaluate(async (publicationId) => {
        const res = await fetch("/api/youtube/feedback/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publicationId }),
        });
        return { status: res.status, body: await res.json() };
      }, foreign.publicationId);
      expect(result.status).toBe(404);
    } finally {
      await cleanup(foreign, otherId);
      await db.user.delete({ where: { id: otherId } });
    }
  });
});
