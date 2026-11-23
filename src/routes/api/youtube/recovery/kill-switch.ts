import { createFileRoute } from "@tanstack/react-router";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { isRecoveryKillSwitchEnabled, setRecoveryKillSwitch } from "@/lib/youtube/recovery-guard";

export const Route = createFileRoute("/api/youtube/recovery/kill-switch")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        const enabled = await isRecoveryKillSwitchEnabled();
        return Response.json({ enabled }, { headers: { "Cache-Control": "private, no-store" } });
      },
      POST: async ({ request }: { request: Request }) => {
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
        const enabled = (body as { enabled?: boolean })?.enabled === true;

        await setRecoveryKillSwitch(enabled);
        return Response.json({ enabled });
      },
    },
  },
});
