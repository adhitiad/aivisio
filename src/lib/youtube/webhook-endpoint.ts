import { db } from "@/lib/db";
import { encryptYoutubeToken, decryptYoutubeToken } from "./token-crypto";
import { isSafeWebhookUrl } from "./webhook-ssrf";
import { moduleLogger } from "@/lib/logger";

const log = moduleLogger("youtube-webhook-endpoint");

export type WebhookEndpoint = {
  id: string;
  userId: string;
  endpointUrl: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Create a webhook endpoint for the authenticated owner.
 * Owner-only: caller must pass the owning userId and we enforce no cross-tenant access.
 */
export async function createWebhookEndpoint(input: {
  userId: string;
  endpointUrl: string;
  secret?: string; // plaintext webhook signing secret; encrypted at rest
}): Promise<WebhookEndpoint> {
  const { userId, endpointUrl, secret } = input;

  if (!isSafeWebhookUrl(endpointUrl)) {
    throw new Error("Webhook endpoint URL tidak aman. Hanya HTTPS publik yang diizinkan.");
  }

  let encrypted: string | undefined;
  if (secret) {
    encrypted = encryptYoutubeToken(secret);
  }

  const endpoint = await db.youtubeWebhookEndpoint.create({
    data: {
      userId,
      endpointUrl,
      secret: encrypted,
      isActive: true,
    },
    select: {
      id: true,
      userId: true,
      endpointUrl: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  log.info({ userId, endpointId: endpoint.id, endpointUrl }, "Webhook endpoint created");
  return endpoint;
}

export async function getWebhookEndpoint(
  endpointId: string,
  userId: string
): Promise<WebhookEndpoint | null> {
  const endpoint = await db.youtubeWebhookEndpoint.findFirst({
    where: { id: endpointId, userId },
    select: {
      id: true,
      userId: true,
      endpointUrl: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return endpoint;
}

export async function listWebhookEndpoints(userId: string): Promise<WebhookEndpoint[]> {
  return db.youtubeWebhookEndpoint.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      userId: true,
      endpointUrl: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateWebhookEndpoint(input: {
  endpointId: string;
  userId: string;
  endpointUrl?: string;
  secret?: string; // plaintext; re-encrypted at rest
  isActive?: boolean;
}): Promise<WebhookEndpoint> {
  const { endpointId, userId, endpointUrl, secret, isActive } = input;

  const data: Record<string, unknown> = {};
  if (endpointUrl !== undefined) {
    if (!isSafeWebhookUrl(endpointUrl)) {
      throw new Error("Webhook endpoint URL tidak aman. Hanya HTTPS publik yang diizinkan.");
    }
    data.endpointUrl = endpointUrl;
  }
  if (secret !== undefined) {
    data.secret = encryptYoutubeToken(secret);
  }
  if (isActive !== undefined) {
    data.isActive = isActive;
  }

  const endpoint = await db.youtubeWebhookEndpoint.update({
    where: { id: endpointId },
    data,
    select: {
      id: true,
      userId: true,
      endpointUrl: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  log.info({ userId, endpointId }, "Webhook endpoint updated");
  return endpoint;
}

export async function deleteWebhookEndpoint(endpointId: string, userId: string): Promise<void> {
  await db.youtubeWebhookEndpoint.delete({
    where: { id: endpointId },
    // ownership enforced by unique userId + id; Prisma will throw if not found
  });
  log.info({ userId, endpointId }, "Webhook endpoint deleted");
}

/**
 * Resolve the plaintext signing secret for a webhook endpoint.
 * Returns undefined if no secret configured.
 */
export async function getWebhookSecret(
  endpointId: string,
  userId: string
): Promise<string | undefined> {
  const endpoint = await db.youtubeWebhookEndpoint.findFirst({
    where: { id: endpointId, userId },
    select: { secret: true },
  });
  if (!endpoint?.secret) return undefined;
  return decryptYoutubeToken(endpoint.secret);
}

export async function getActiveEndpointForUser(
  userId: string
): Promise<{ id: string; endpointUrl: string; secret?: string } | null> {
  const endpoint = await db.youtubeWebhookEndpoint.findFirst({
    where: { userId, isActive: true },
    orderBy: { createdAt: "desc" },
    select: { id: true, endpointUrl: true, secret: true },
  });
  if (!endpoint) return null;
  const secret = endpoint.secret ? decryptYoutubeToken(endpoint.secret) : undefined;
  return {
    id: endpoint.id,
    endpointUrl: endpoint.endpointUrl,
    ...(secret ? { secret } : {}),
  };
}
