import { createFileRoute } from "@tanstack/react-router";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { moduleLogger } from "@/lib/logger";
import { getWebhookDelivery } from "@/lib/youtube/webhook-delivery";

const log = moduleLogger("youtube-webhook-delivery-api");

export const Route = createFileRoute("/api/youtube/webhook-delivery/$deliveryId")({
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
