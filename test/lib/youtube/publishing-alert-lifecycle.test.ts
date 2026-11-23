import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  acknowledgeYoutubePublishingAlert,
  snoozeYoutubePublishingAlert,
} from "@/lib/youtube/publishing-alert-lifecycle";

describe("P3.9.2 — Publishing alert lifecycle", () => {
  const OWNER_ID = `alert-lifecycle-owner-${randomUUID()}`;
  const OTHER_ID = `alert-lifecycle-other-${randomUUID()}`;
  const alertIds: string[] = [];

  beforeAll(async () => {
    await db.user.createMany({
      data: [
        {
          id: OWNER_ID,
          name: "Alert Owner",
          email: `${OWNER_ID}@example.test`,
        },
        {
          id: OTHER_ID,
          name: "Alert Other",
          email: `${OTHER_ID}@example.test`,
        },
      ],
    });
  });

  afterAll(async () => {
    if (alertIds.length) {
      await db.youtubePublishingAlert.deleteMany({
        where: { id: { in: alertIds } },
      });
    }
    await db.user.deleteMany({ where: { id: { in: [OWNER_ID, OTHER_ID] } } });
  });

  async function createAlert(input: { userId?: string; status?: string } = {}) {
    const suffix = randomUUID();
    const alert = await db.youtubePublishingAlert.create({
      data: {
        userId: input.userId ?? OWNER_ID,
        fingerprint: `alert-lifecycle-${suffix}`,
        severity: "critical",
        status: input.status ?? "active",
        title: "Worker heartbeat stale",
        detail: "Tidak ada heartbeat worker selama 20 menit.",
      },
    });
    alertIds.push(alert.id);
    return alert;
  }

  test("owner can acknowledge an active alert", async () => {
    const alert = await createAlert();
    const result = await acknowledgeYoutubePublishingAlert(
      alert.id,
      OWNER_ID,
      "owner@example.test"
    );

    expect(result.count).toBe(1);
    const stored = await db.youtubePublishingAlert.findUniqueOrThrow({
      where: { id: alert.id },
    });
    expect(stored.acknowledgedBy).toBe("owner@example.test");
    expect(stored.acknowledgedAt).not.toBeNull();
  });

  test("owner can snooze an active alert until a later time", async () => {
    const alert = await createAlert();
    const until = new Date(Date.now() + 60 * 60_000);
    const result = await snoozeYoutubePublishingAlert(alert.id, OWNER_ID, until);

    expect(result.count).toBe(1);
    const stored = await db.youtubePublishingAlert.findUniqueOrThrow({
      where: { id: alert.id },
    });
    expect(stored.snoozedUntil?.getTime()).toBe(until.getTime());
  });

  test("another user cannot acknowledge or snooze the alert", async () => {
    const alert = await createAlert();

    const acknowledged = await acknowledgeYoutubePublishingAlert(
      alert.id,
      OTHER_ID,
      "other@example.test"
    );
    const snoozed = await snoozeYoutubePublishingAlert(
      alert.id,
      OTHER_ID,
      new Date(Date.now() + 60 * 60_000)
    );

    expect(acknowledged.count).toBe(0);
    expect(snoozed.count).toBe(0);
    const stored = await db.youtubePublishingAlert.findUniqueOrThrow({
      where: { id: alert.id },
    });
    expect(stored.acknowledgedAt).toBeNull();
    expect(stored.snoozedUntil).toBeNull();
  });

  test("resolved alerts cannot be acknowledged or snoozed", async () => {
    const alert = await createAlert({ status: "resolved" });

    const acknowledged = await acknowledgeYoutubePublishingAlert(
      alert.id,
      OWNER_ID,
      "owner@example.test"
    );
    const snoozed = await snoozeYoutubePublishingAlert(
      alert.id,
      OWNER_ID,
      new Date(Date.now() + 60 * 60_000)
    );

    expect(acknowledged.count).toBe(0);
    expect(snoozed.count).toBe(0);
  });
});
