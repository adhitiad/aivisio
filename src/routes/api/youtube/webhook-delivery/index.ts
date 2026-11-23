import { createFileRoute } from "@tanstack/react-router";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { moduleLogger } from "@/lib/logger";
import { listWebhookDeliveries, getWebhookDelivery } from "@/lib/youtube/webhook-delivery";

const log = moduleLogger("youtube-webhook-delivery-api");

export const Route = createFileRoute("/api/youtube/webhook-delivery/")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        const url = new URL(request.url);
        const take = Math.min(Math.max(parseInt(url.searchParams.get("take") ?? "20", 10), 1), 100);
        const cursor = url.searchParams.get("cursor") || undefined;

        const deliveries = await listWebhookDeliveries(session.user.id, {
          take,
          cursor,
        });
        return Response.json({ deliveries }, { headers: { "Cache-Control": "private, no-store" } });
      },
    },
  },
});

export const RouteById = createFileRoute("/api/youtube/webhook-delivery/$deliveryId")({
  server: {
    handlers: {
      GET: async ({ request, params }: { request: Request; params: { deliveryId: string } }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        const delivery = await getWebhookDelivery(params.deliveryId, session.user.id);
        if (!delivery)
          return Response.json({ error: "Pengiriman tidak ditemukan." }, { status: 404 });

        return Response.json({ delivery }, { headers: { "Cache-Control": "private, no-store" } });
      },
    },
  },
});
