import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import { syncYoutubePublishingAlerts } from "@/lib/youtube/publishing-alerts";

describe("DEC-02 — publishing alert notification channel is webhook only", () => {
  const userId = `alert-webhook-owner-${randomUUID()}`;
  const youtubeChannelId = `alert-webhook-channel-${randomUUID()}`;
  const idempotencyKey = `alert-webhook-publication-${randomUUID()}`;

  beforeAll(async () => {
    await db.user.create({
      data: {
        id: userId,
        name: "Alert Webhook Owner",
        email: `${userId}@example.test`,
      },
    });
    const channel = await db.youtubeChannel.create({
      data: { userId, youtubeChannelId, title: "E2E Channel" },
    });
    const project = await db.videoProject.create({
      data: {
        userId,
        topic: "Alert webhook test",
        format: "short",
        style: "default",
        renderMode: "fast",
        voice: "off",
      },
    });
    await db.youtubePublication.create({
      data: {
        userId,
        channelId: channel.id,
        videoProjectId: project.id,
        idempotencyKey,
        title: "Exhausted publication",
        status: "failed",
        uploadAttempts: 8,
        maxUploadAttempts: 8,
      },
    });
    await db.youtubeWebhookEndpoint.create({
      data: {
        userId,
        endpointUrl: `https://hooks.example.test/${randomUUID()}`,
      },
    });
  });

  afterAll(async () => {
    await db.youtubeWebhookDelivery.deleteMany({ where: { userId } });
    await db.notification.deleteMany({ where: { userId } });
    await db.youtubeWebhookEndpoint.deleteMany({ where: { userId } });
    await db.youtubePublishingAlert.deleteMany({ where: { userId } });
    await db.youtubePublication.deleteMany({ where: { userId } });
    await db.videoProject.deleteMany({ where: { userId } });
    await db.youtubeChannel.deleteMany({ where: { userId } });
    await db.user.delete({ where: { id: userId } });
  });

  test("new alert enqueues a webhook event and no in-app notification", async () => {
    const result = await syncYoutubePublishingAlerts(new Date());

    expect(result.webhooksEnqueued).toBeGreaterThanOrEqual(1);
    const deliveries = await db.youtubeWebhookDelivery.findMany({
      where: { userId, eventName: "youtube.publishing.alert.created" },
    });
    expect(deliveries.length).toBeGreaterThanOrEqual(1);
    expect(
      deliveries.some(
        (delivery) => (delivery.payload as { title?: string }).title === "Publikasi gagal"
      )
    ).toBe(true);

    const notifications = await db.notification.findMany({ where: { userId } });
    expect(notifications).toHaveLength(0);

    const alert = await db.youtubePublishingAlert.findFirstOrThrow({
      where: { userId, fingerprint: "failed-publications" },
    });
    expect(alert.notificationId).toBeNull();
  });

  test("repeated sync does not duplicate the webhook event", async () => {
    const before = await db.youtubeWebhookDelivery.count({
      where: { userId, eventName: "youtube.publishing.alert.created" },
    });

    await syncYoutubePublishingAlerts(new Date());

    const after = await db.youtubeWebhookDelivery.count({
      where: { userId, eventName: "youtube.publishing.alert.created" },
    });
    expect(after).toBe(before);
  });
});
