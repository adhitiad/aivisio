import type { InputJsonValue } from "@prisma/client/runtime/client";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { moduleLogger } from "@/lib/logger";
import { isSafeWebhookUrl } from "./webhook-ssrf";
import { getWebhookSecret } from "./webhook-endpoint";

const log = moduleLogger("youtube-webhook-delivery");

const DEFAULT_MAX_ATTEMPTS = 5;
const BASE_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 60 * 60 * 1000;
const HTTP_TIMEOUT_MS = 30_000;

export type WebhookDelivery = {
  id: string;
  userId: string;
  endpointId: string | null;
  endpointUrl: string;
  eventName: string;
  payload: unknown;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: Date;
  deliveredAt: Date | null;
  idempotencyKey: string;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type WebhookEvent = {
  eventName: string;
  payload: unknown;
  userId: string;
  endpointId?: string;
  idempotencyKey?: string;
};

export function signWebhookPayload(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function verifyWebhookSignature(
  secret: string,
  payload: string,
  signature: string
): boolean {
  const expected = signWebhookPayload(secret, payload);
  try {
    return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex"));
  } catch {
    return false;
  }
}

export async function enqueueWebhookDelivery(event: WebhookEvent): Promise<string[]> {
  const { userId, eventName, payload, endpointId, idempotencyKey: providedKey } = event;

  let endpointUrl: string | null = null;
  let resolvedEndpointId: string | null = null;

  if (endpointId) {
    const ep = await db.youtubeWebhookEndpoint.findFirst({
      where: { id: endpointId, userId, isActive: true },
      select: { id: true, endpointUrl: true },
    });
    if (ep) {
      resolvedEndpointId = ep.id;
      endpointUrl = ep.endpointUrl;
    }
  } else {
    const active = await db.youtubeWebhookEndpoint.findFirst({
      where: { userId, isActive: true },
      orderBy: { createdAt: "desc" },
      select: { id: true, endpointUrl: true },
    });
    if (active) {
      resolvedEndpointId = active.id;
      endpointUrl = active.endpointUrl;
    }
  }

  if (!endpointUrl || !isSafeWebhookUrl(endpointUrl)) {
    log.warn(
      { userId, eventName, endpointId },
      "No active safe webhook endpoint; skipping enqueue"
    );
    return [];
  }

  const idempotencyKey =
    providedKey || `${userId}:${eventName}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  const payloadStr = JSON.stringify(payload);

  const existing = await db.youtubeWebhookDelivery.findUnique({
    where: { idempotencyKey },
    select: { id: true },
  });
  if (existing) {
    log.info(
      { idempotencyKey, eventName },
      "Webhook delivery already enqueued; skipping duplicate"
    );
    return [existing.id];
  }

  const delivery = await db.youtubeWebhookDelivery.create({
    data: {
      userId,
      endpointId: resolvedEndpointId,
      endpointUrl,
      eventName,
      payload: payload as InputJsonValue,
      status: "pending",
      maxAttempts: DEFAULT_MAX_ATTEMPTS,
      nextAttemptAt: new Date(),
      idempotencyKey,
    },
    select: { id: true },
  });

  log.info(
    { deliveryId: delivery.id, userId, eventName, endpointUrl },
    "Webhook delivery enqueued"
  );
  return [delivery.id];
}

export function computeBackoffMs(attempt: number): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const base = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.min(20, safeAttempt - 1));
  const jitter = Math.random() * 0.4 + 0.8;
  return Math.min(MAX_BACKOFF_MS, Math.round(base * jitter));
}

export async function processWebhookDeliveries(now: Date = new Date()): Promise<number> {
  const due = await db.youtubeWebhookDelivery.findMany({
    where: {
      status: { in: ["pending", "retrying"] },
      nextAttemptAt: { lte: now },
    },
    orderBy: { nextAttemptAt: "asc" },
    take: 50,
  });

  let processed = 0;
  for (const delivery of due) {
    processed += 1;
    await attemptDelivery(delivery);
  }
  return processed;
}

async function attemptDelivery(delivery: WebhookDelivery): Promise<void> {
  const { id, endpointUrl, eventName, payload, attemptCount, maxAttempts, idempotencyKey, userId } =
    delivery;

  const now = new Date();
  const nextAttempt = attemptCount + 1;

  let secret: string | undefined;
  if (delivery.endpointId) {
    secret = await getWebhookSecret(delivery.endpointId, userId).catch(() => undefined);
  }

  const payloadStr = JSON.stringify(payload);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Idempotency-Key": idempotencyKey,
    "Webhook-Event": eventName,
    "Webhook-Delivery": id,
  };
  if (secret) {
    headers["X-Webhook-Signature"] = "sha256=" + signWebhookPayload(secret, payloadStr);
  }

  let success = false;
  let errorMessage: string | null = null;
  let statusCode: number | null = null;

  try {
    if (!isSafeWebhookUrl(endpointUrl)) {
      throw new Error("Webhook endpoint URL tidak aman (SSRF guard)");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);

    const response = await fetch(endpointUrl, {
      method: "POST",
      headers,
      body: payloadStr,
      redirect: "error",
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    statusCode = response.status;
    const body = await response.text().catch(() => "");

    if (response.status >= 200 && response.status < 300) {
      success = true;
      log.info({ deliveryId: id, userId, eventName, statusCode, endpointUrl }, "Webhook delivered");
    } else {
      errorMessage = `HTTP ${response.status}: ${body.slice(0, 300)}`;
      log.warn(
        {
          deliveryId: id,
          userId,
          eventName,
          statusCode,
          endpointUrl,
          error: errorMessage,
        },
        "Webhook delivery rejected"
      );
    }
  } catch (error) {
    errorMessage = error instanceof Error ? error.message.slice(0, 500) : "Unknown delivery error";
    log.error(
      { deliveryId: id, userId, eventName, endpointUrl, error: errorMessage },
      "Webhook delivery failed"
    );
  }

  const isClientError = statusCode !== null && statusCode >= 400 && statusCode < 500;

  if (success) {
    await db.youtubeWebhookDelivery.update({
      where: { id },
      data: {
        status: "delivered",
        deliveredAt: now,
        attemptCount: nextAttempt,
        error: null,
        updatedAt: now,
      },
    });
    return;
  }

  const shouldRetry = !isClientError && nextAttempt < maxAttempts;

  if (shouldRetry) {
    await db.youtubeWebhookDelivery.update({
      where: { id },
      data: {
        status: "retrying",
        attemptCount: nextAttempt,
        nextAttemptAt: new Date(now.getTime() + computeBackoffMs(nextAttempt)),
        error: errorMessage,
        updatedAt: now,
      },
    });
  } else {
    await db.youtubeWebhookDelivery.update({
      where: { id },
      data: {
        status: isClientError ? "failed" : "dead-letter",
        attemptCount: nextAttempt,
        error: errorMessage,
        updatedAt: now,
      },
    });
  }
}

export async function listWebhookDeliveries(
  userId: string,
  opts: { take?: number; cursor?: string } = {}
): Promise<WebhookDelivery[]> {
  return db.youtubeWebhookDelivery.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: opts.take ?? 20,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      userId: true,
      endpointId: true,
      endpointUrl: true,
      eventName: true,
      payload: true,
      status: true,
      attemptCount: true,
      maxAttempts: true,
      nextAttemptAt: true,
      deliveredAt: true,
      idempotencyKey: true,
      error: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function getWebhookDelivery(
  deliveryId: string,
  userId: string
): Promise<WebhookDelivery | null> {
  return db.youtubeWebhookDelivery.findFirst({
    where: { id: deliveryId, userId },
    select: {
      id: true,
      userId: true,
      endpointId: true,
      endpointUrl: true,
      eventName: true,
      payload: true,
      status: true,
      attemptCount: true,
      maxAttempts: true,
      nextAttemptAt: true,
      deliveredAt: true,
      idempotencyKey: true,
      error: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}
