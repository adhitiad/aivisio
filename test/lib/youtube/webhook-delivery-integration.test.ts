import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";

// Encryption key required for webhook endpoint secret storage (token-crypto).
process.env.PROVIDER_ENCRYPTION_KEY ??= "test-provider-encryption-key-32chars!!";
process.env.BETTER_AUTH_SECRET ??= "test-better-auth-secret-32-characters!!";

import { db } from "@/lib/db";
import {
  computeBackoffMs,
  enqueueWebhookDelivery,
  getWebhookDelivery,
  listWebhookDeliveries,
  processWebhookDeliveries,
  signWebhookPayload,
} from "@/lib/youtube/webhook-delivery";
import { createWebhookEndpoint } from "@/lib/youtube/webhook-endpoint";

describe("P3.9.3 — Webhook delivery integration (controlled receiver via fetch mock)", () => {
  const USER_ID = `webhook-int-user-${randomUUID()}`;
  const OTHER_USER_ID = `webhook-int-other-${randomUUID()}`;
  let endpointId: string;
  const createdDeliveryIds: string[] = [];
  const createdEndpointIds: string[] = [];
  const originalFetch = globalThis.fetch;

  beforeAll(async () => {
    await db.user.createMany({
      data: [
        {
          id: USER_ID,
          name: "Webhook Int User",
          email: `${USER_ID}@example.test`,
        },
        {
          id: OTHER_USER_ID,
          name: "Webhook Int Other",
          email: `${OTHER_USER_ID}@example.test`,
        },
      ],
    });
    const endpoint = await createWebhookEndpoint({
      userId: USER_ID,
      endpointUrl: "https://hooks.example.test/receiver",
      secret: "whsec_integration_secret",
    });
    endpointId = endpoint.id;
    createdEndpointIds.push(endpointId);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    if (createdDeliveryIds.length) {
      await db.youtubeWebhookDelivery.deleteMany({
        where: { id: { in: createdDeliveryIds } },
      });
    }
    if (createdEndpointIds.length) {
      await db.youtubeWebhookEndpoint.deleteMany({
        where: { id: { in: createdEndpointIds } },
      });
    }
    await db.user.deleteMany({
      where: { id: { in: [USER_ID, OTHER_USER_ID] } },
    });
  });

  function trackDelivery(id: string): string {
    createdDeliveryIds.push(id);
    return id;
  }

  const PROCESS_AT = new Date("2026-06-01T12:00:00.000Z");

  async function makeDueAndProcess(deliveryId: string): Promise<void> {
    await db.youtubeWebhookDelivery.update({
      where: { id: deliveryId },
      data: { nextAttemptAt: new Date(PROCESS_AT.getTime() - 1000) },
    });
    await processWebhookDeliveries(PROCESS_AT);
  }

  test("delivers signed payload to controlled receiver and records ledger as delivered", async () => {
    const payload = { hello: "world", nonce: randomUUID() };
    const idempotencyKey = `int-success-${randomUUID()}`;
    const [deliveryId] = await enqueueWebhookDelivery({
      userId: USER_ID,
      eventName: "youtube.test.success",
      payload,
      endpointId,
      idempotencyKey,
    });
    expect(deliveryId).toBeTruthy();
    trackDelivery(deliveryId!);

    let captured: { url: string; init?: RequestInit } | null = null;
    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      captured = { url: String(url), init };
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    await processWebhookDeliveries(new Date(Date.now() + 60_000));

    expect(captured).not.toBeNull();
    expect(captured!.url).toBe("https://hooks.example.test/receiver");
    const headers = (captured!.init?.headers ?? {}) as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers["Idempotency-Key"]).toBe(idempotencyKey);
    expect(headers["Webhook-Event"]).toBe("youtube.test.success");
    expect(headers["Webhook-Delivery"]).toBe(deliveryId);

    const body = String(captured!.init?.body ?? "");
    expect(body).toBe(JSON.stringify(payload));
    const expectedSig = "sha256=" + signWebhookPayload("whsec_integration_secret", body);
    expect(headers["X-Webhook-Signature"]).toBe(expectedSig);

    const stored = await getWebhookDelivery(deliveryId!, USER_ID);
    expect(stored).not.toBeNull();
    expect(stored!.status).toBe("delivered");
    expect(stored!.attemptCount).toBe(1);
    expect(stored!.deliveredAt === null).toBe(false);
    expect(stored!.error).toBeNull();
  });

  test("idempotency: same idempotency key does not create duplicate delivery (replay protection on enqueue)", async () => {
    const idempotencyKey = `int-idem-${randomUUID()}`;
    const [first] = await enqueueWebhookDelivery({
      userId: USER_ID,
      eventName: "youtube.test.idem",
      payload: { once: true },
      endpointId,
      idempotencyKey,
    });
    const [second] = await enqueueWebhookDelivery({
      userId: USER_ID,
      eventName: "youtube.test.idem",
      payload: { once: true },
      endpointId,
      idempotencyKey,
    });
    expect(first).toBe(second);
    trackDelivery(first!);

    const count = await db.youtubeWebhookDelivery.count({
      where: { idempotencyKey },
    });
    expect(count).toBe(1);
  });

  test("server error schedules retry with bounded backoff and records ledger", async () => {
    const idempotencyKey = `int-retry-${randomUUID()}`;
    const [deliveryId] = await enqueueWebhookDelivery({
      userId: USER_ID,
      eventName: "youtube.test.retry",
      payload: { retry: true },
      endpointId,
      idempotencyKey,
    });
    trackDelivery(deliveryId!);

    globalThis.fetch = vi.fn(
      async () => new Response("upstream error", { status: 500 })
    ) as typeof fetch;
    await makeDueAndProcess(deliveryId!);

    const stored = await getWebhookDelivery(deliveryId!, USER_ID);
    expect(stored).not.toBeNull();
    expect(stored!.status).toBe("retrying");
    expect(stored!.attemptCount).toBe(1);
    expect(stored!.deliveredAt).toBeNull();
    expect(stored!.error).toContain("HTTP 500");
    expect(stored!.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    // backoff cap invariant (first attempt base is bounded by computeBackoffMs)
    expect(stored!.nextAttemptAt.getTime() - Date.now()).toBeLessThanOrEqual(
      60 * 60 * 1000 + 5_000
    );
  });

  test("4xx client error is not retried (marked failed)", async () => {
    const idempotencyKey = `int-4xx-${randomUUID()}`;
    const [deliveryId] = await enqueueWebhookDelivery({
      userId: USER_ID,
      eventName: "youtube.test.4xx",
      payload: { bad: true },
      endpointId,
      idempotencyKey,
    });
    trackDelivery(deliveryId!);

    globalThis.fetch = vi.fn(
      async () => new Response("bad request", { status: 400 })
    ) as typeof fetch;
    await makeDueAndProcess(deliveryId!);

    const stored = await getWebhookDelivery(deliveryId!, USER_ID);
    expect(stored).not.toBeNull();
    expect(stored!.status).toBe("failed");
    expect(stored!.attemptCount).toBe(1);
    expect(stored!.error).toContain("HTTP 400");
  });

  test("SSRF guard blocks unsafe endpoint URL at delivery time (defense in depth)", async () => {
    const id = randomUUID();
    await db.youtubeWebhookDelivery.create({
      data: {
        id,
        userId: USER_ID,
        endpointId: null,
        endpointUrl: "https://127.0.0.1/internal-hook",
        eventName: "youtube.test.ssrf",
        payload: { ssrf: true } as any,
        status: "pending",
        attemptCount: 0,
        maxAttempts: 5,
        nextAttemptAt: new Date(PROCESS_AT.getTime() - 1000),
        idempotencyKey: `int-ssrf-${randomUUID()}`,
      },
    });
    trackDelivery(id);

    let fetchCalled = false;
    globalThis.fetch = vi.fn(async () => {
      fetchCalled = true;
      return new Response("ok", { status: 200 });
    }) as typeof fetch;

    await processWebhookDeliveries(PROCESS_AT);

    expect(fetchCalled).toBe(false);
    const stored = await getWebhookDelivery(id, USER_ID);
    expect(stored).not.toBeNull();
    expect(stored!.status).toBe("retrying"); // first attempt failed SSRF check, not a 4xx
    expect(stored!.error).toContain("SSRF");
  });

  test("delivery ledger is owner-scoped (cross-user isolation)", async () => {
    const idempotencyKey = `int-scope-${randomUUID()}`;
    const [deliveryId] = await enqueueWebhookDelivery({
      userId: USER_ID,
      eventName: "youtube.test.scope",
      payload: { scoped: true },
      endpointId,
      idempotencyKey,
    });
    trackDelivery(deliveryId!);

    const ownerView = await getWebhookDelivery(deliveryId!, USER_ID);
    const otherView = await getWebhookDelivery(deliveryId!, OTHER_USER_ID);
    expect(ownerView).not.toBeNull();
    expect(otherView).toBeNull();

    const otherList = await listWebhookDeliveries(OTHER_USER_ID);
    expect(otherList.some((d) => d.id === deliveryId)).toBe(false);
  });

  test("computeBackoffMs remains bounded (cap invariant)", () => {
    for (const attempt of [1, 2, 5, 10, 50, 100]) {
      const b = computeBackoffMs(attempt);
      expect(b).toBeGreaterThan(0);
      expect(b).toBeLessThanOrEqual(60 * 60 * 1000);
    }
  });
});
