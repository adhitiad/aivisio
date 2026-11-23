import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { moduleLogger } from "@/lib/logger";
import {
  getWebhookEndpoint,
  updateWebhookEndpoint,
  deleteWebhookEndpoint,
} from "@/lib/youtube/webhook-endpoint";

const log = moduleLogger("youtube-webhooks-api");

const UpdateEndpointBody = z.object({
  endpointUrl: z
    .string()
    .url()
    .refine((u) => u.startsWith("https://"), { message: "Only HTTPS allowed" })
    .optional(),
  secret: z.string().min(8).max(255).optional(),
  isActive: z.boolean().optional(),
});

export const Route = createFileRoute("/api/youtube/webhooks/$endpointId")({
  server: {
    handlers: {
      GET: async ({ request, params }: { request: Request; params: { endpointId: string } }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        const endpoint = await getWebhookEndpoint(params.endpointId, session.user.id);
        if (!endpoint)
          return Response.json({ error: "Endpoint tidak ditemukan." }, { status: 404 });

        return Response.json({ endpoint }, { headers: { "Cache-Control": "private, no-store" } });
      },
      PATCH: async ({ request, params }: { request: Request; params: { endpointId: string } }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
        }

        const parsed = UpdateEndpointBody.safeParse(body);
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
          const endpoint = await updateWebhookEndpoint({
            endpointId: params.endpointId,
            userId: session.user.id,
            endpointUrl: parsed.data.endpointUrl,
            secret: parsed.data.secret,
            isActive: parsed.data.isActive,
          });
          return Response.json({ endpoint });
        } catch (error) {
          log.error(
            {
              userId: session.user.id,
              endpointId: params.endpointId,
              error: error instanceof Error ? error.message : "unknown",
            },
            "Update webhook endpoint failed"
          );
          return Response.json(
            {
              error: error instanceof Error ? error.message : "Gagal memperbarui endpoint webhook.",
            },
            { status: 400 }
          );
        }
      },
      DELETE: async ({ request, params }: { request: Request; params: { endpointId: string } }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        try {
          await deleteWebhookEndpoint(params.endpointId, session.user.id);
          return Response.json({ ok: true });
        } catch (error) {
          log.error(
            {
              userId: session.user.id,
              endpointId: params.endpointId,
              error: error instanceof Error ? error.message : "unknown",
            },
            "Delete webhook endpoint failed"
          );
          return Response.json(
            {
              error: error instanceof Error ? error.message : "Gagal menghapus endpoint webhook.",
            },
            { status: 400 }
          );
        }
      },
    },
  },
});
