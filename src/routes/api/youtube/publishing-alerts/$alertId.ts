import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { db } from "@/lib/db";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { rateLimit } from "@/lib/rate-limit";
import { moduleLogger } from "@/lib/logger";
import {
  acknowledgeYoutubePublishingAlert,
  snoozeYoutubePublishingAlert,
} from "@/lib/youtube/publishing-alert-lifecycle";

const log = moduleLogger("youtube-publishing-alerts-api");

const UpdateAlertBody = z.object({
  action: z.enum(["acknowledge", "snooze"]),
  snoozeMinutes: z.number().int().min(5).max(1_440).optional(),
});

const alertSelect = {
  id: true,
  severity: true,
  status: true,
  title: true,
  detail: true,
  firstSeenAt: true,
  lastSeenAt: true,
  acknowledgedBy: true,
  acknowledgedAt: true,
  snoozedUntil: true,
  escalatedAt: true,
  escalationLevel: true,
  resolvedAt: true,
  notificationId: true,
} as const;

export const Route = createFileRoute("/api/youtube/publishing-alerts/$alertId")({
  server: {
    handlers: {
      PATCH: async ({ request, params }: { request: Request; params: { alertId: string } }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        if (!rateLimit(`publishing-alerts:update:${session.user.id}`, 30, 60_000)) {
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

        const parsed = UpdateAlertBody.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            {
              error: "Permintaan tidak valid.",
              issues: parsed.error.flatten(),
            },
            { status: 400 }
          );
        }

        const userId = session.user.id;
        const snoozeUntil = new Date(Date.now() + (parsed.data.snoozeMinutes ?? 60) * 60_000);

        try {
          const result =
            parsed.data.action === "acknowledge"
              ? await acknowledgeYoutubePublishingAlert(
                  params.alertId,
                  userId,
                  session.user.email ?? userId
                )
              : await snoozeYoutubePublishingAlert(params.alertId, userId, snoozeUntil);

          if (result.count === 0) {
            return Response.json(
              { error: "Peringatan tidak ditemukan atau sudah tidak aktif." },
              { status: 404 }
            );
          }

          const alert = await db.youtubePublishingAlert.findFirst({
            where: { id: params.alertId, userId },
            select: alertSelect,
          });

          return Response.json({ alert }, { headers: { "Cache-Control": "private, no-store" } });
        } catch (error) {
          log.error(
            {
              userId,
              alertId: params.alertId,
              action: parsed.data.action,
              error: error instanceof Error ? error.message : "unknown",
            },
            "Update publishing alert failed"
          );
          return Response.json({ error: "Gagal memperbarui peringatan." }, { status: 500 });
        }
      },
    },
  },
});
