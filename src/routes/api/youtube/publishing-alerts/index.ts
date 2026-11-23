import { createFileRoute } from "@tanstack/react-router";
import { db } from "@/lib/db";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { getEscalationPolicySummary } from "@/lib/youtube/publishing-escalation";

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

export const Route = createFileRoute("/api/youtube/publishing-alerts/")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        const url = new URL(request.url);
        const take = Math.min(Math.max(parseInt(url.searchParams.get("take") ?? "20", 10), 1), 50);

        const alerts = await db.youtubePublishingAlert.findMany({
          where: { userId: session.user.id },
          orderBy: { lastSeenAt: "desc" },
          take,
          select: alertSelect,
        });

        const policy = getEscalationPolicySummary();

        return Response.json(
          {
            alerts,
            policy: {
              escalationWindowMinutes: Math.round(policy.escalationWindowMs / 60_000),
              maxEscalationLevel: policy.maxEscalationLevel,
              channels: ["in-app", "webhook"],
            },
          },
          { headers: { "Cache-Control": "private, no-store" } }
        );
      },
    },
  },
});
