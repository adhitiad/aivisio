import "./env";

import { randomUUID } from "node:crypto";
import { expect, test as base } from "@playwright/test";
import { makeSignature } from "better-auth/crypto";
import { db } from "../../src/lib/db";
import { E2E_BASE_URL } from "./config";

export type PublishingOwner = {
  userId: string;
  email: string;
  alertId: string;
  alertTitle: string;
  deliveryId: string;
};

/**
 * Sesi BetterAuth dibuat langsung di DB (bukan auth bypass produk). Setiap tes
 * memakai user unik agar `fullyParallel` tidak saling mengganggu.
 */
export const test = base.extend<{ owner: PublishingOwner }>({
  owner: async ({ context }, use) => {
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!secret) throw new Error("BETTER_AUTH_SECRET wajib tersedia untuk E2E publishing.");

    const suffix = randomUUID().slice(0, 12);
    const userId = `e2e-publishing-${suffix}`;
    const email = `${userId}@example.test`;
    const sessionToken = randomUUID();
    const alertTitle = `E2E Worker Alert ${suffix}`;

    await db.user.create({
      data: { id: userId, name: "E2E Publishing Owner", email },
    });
    await db.session.create({
      data: {
        token: sessionToken,
        userId,
        expiresAt: new Date(Date.now() + 60 * 60_000),
      },
    });

    const alert = await db.youtubePublishingAlert.create({
      data: {
        userId,
        fingerprint: `e2e-publishing-${suffix}`,
        severity: "critical",
        status: "active",
        title: alertTitle,
        detail: "Heartbeat worker tidak terdeteksi selama 20 menit.",
      },
    });

    const delivery = await db.youtubeWebhookDelivery.create({
      data: {
        userId,
        endpointUrl: "https://hooks.example.test/aiviso",
        eventName: "youtube.publishing.alert.created",
        status: "delivered",
        attemptCount: 1,
        deliveredAt: new Date(),
        idempotencyKey: `e2e-publishing-${suffix}`,
        payload: { alertId: alert.id, title: alertTitle },
      },
    });

    const signature = await makeSignature(sessionToken, secret);
    await context.addCookies([
      {
        name: "better-auth.session_token",
        value: `${sessionToken}.${signature}`,
        url: E2E_BASE_URL,
      },
      { name: "NEXT_LOCALE", value: "id", url: E2E_BASE_URL },
    ]);

    const owner: PublishingOwner = {
      userId,
      email,
      alertId: alert.id,
      alertTitle,
      deliveryId: delivery.id,
    };

    try {
      await use(owner);
    } finally {
      await db.youtubeWebhookDelivery.deleteMany({ where: { userId } });
      await db.youtubeWebhookEndpoint.deleteMany({ where: { userId } });
      await db.youtubePublishingAlert.deleteMany({ where: { userId } });
      await db.session.deleteMany({ where: { userId } });
      await db.user.delete({ where: { id: userId } });
    }
  },
});

export { expect };
