import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { rateLimit } from "@/lib/rate-limit";
import { moduleLogger } from "@/lib/logger";
import {
  createWebhookEndpoint,
  getWebhookEndpoint,
  listWebhookEndpoints,
  updateWebhookEndpoint,
  deleteWebhookEndpoint,
} from "@/lib/youtube/webhook-endpoint";

const log = moduleLogger("youtube-webhooks-api");

const EndpointUrlSchema = z
  .string()
  .url()
  .refine((u) => u.startsWith("https://"), { message: "Only HTTPS allowed" });
const SecretSchema = z.string().min(8).max(255);

const CreateEndpointBody = z.object({
  endpointUrl: EndpointUrlSchema,
  secret: SecretSchema.optional(),
});

const UpdateEndpointBody = z.object({
  endpointUrl: EndpointUrlSchema.optional(),
  secret: SecretSchema.optional(),
  isActive: z.boolean().optional(),
});

export const Route = createFileRoute("/api/youtube/webhooks/")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        const endpoints = await listWebhookEndpoints(session.user.id);
        return Response.json({ endpoints }, { headers: { "Cache-Control": "private, no-store" } });
      },
      POST: async ({ request }: { request: Request }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        if (!rateLimit(`webhooks:create:${session.user.id}`, 10, 60_000)) {
          return Response.json(
            { error: "Terlalu banyak permintaan. Coba lagi nanti." },
            { status: 429 }
          );
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
        }

        const parsed = CreateEndpointBody.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            {
              error: "Permintaan tidak valid.",
              issues: parsed.error.flatten(),
            },
            { status: 400 }
          );
        }

        try {
          const endpoint = await createWebhookEndpoint({
            userId: session.user.id,
            endpointUrl: parsed.data.endpointUrl,
            secret: parsed.data.secret,
          });
          const { secret, ...safeEndpoint } = endpoint as Record<string, unknown>;
          return Response.json({ endpoint: safeEndpoint }, { status: 201 });
        } catch (error) {
          log.error(
            {
              userId: session.user.id,
              error: error instanceof Error ? error.message : "unknown",
            },
            "Create webhook endpoint failed"
          );
          return Response.json(
            {
              error: error instanceof Error ? error.message : "Gagal membuat endpoint webhook.",
            },
            { status: 400 }
          );
        }
      },
    },
  },
});
