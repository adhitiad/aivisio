import { createFileRoute } from "@tanstack/react-router";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { moduleLogger } from "@/lib/logger";
import {
  approveRecoveryAction,
  executeRecoveryAction,
  getRecoveryAction,
} from "@/lib/youtube/recovery-guard";

const log = moduleLogger("youtube-recovery-api");

export const Route = createFileRoute("/api/youtube/recovery/$actionId")({
  server: {
    handlers: {
      POST: async ({ request, params }: { request: Request; params: { actionId: string } }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        const url = new URL(request.url);
        const cmd = url.searchParams.get("cmd");

        if (cmd === "approve") {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
          }
          const approvedBy = (body as { approvedBy?: string })?.approvedBy || session.user.id;

          try {
            const action = await approveRecoveryAction(
              params.actionId,
              session.user.id,
              approvedBy
            );
            return Response.json({ action });
          } catch (error) {
            log.error(
              {
                userId: session.user.id,
                actionId: params.actionId,
                error: error instanceof Error ? error.message : "unknown",
              },
              "Approve recovery action failed"
            );
            return Response.json(
              {
                error: error instanceof Error ? error.message : "Gagal menyetujui aksi recovery.",
              },
              { status: 400 }
            );
          }
        }

        if (cmd === "execute") {
          try {
            const action = await executeRecoveryAction(params.actionId, session.user.id);
            return Response.json({ action });
          } catch (error) {
            log.error(
              {
                userId: session.user.id,
                actionId: params.actionId,
                error: error instanceof Error ? error.message : "unknown",
              },
              "Execute recovery action failed"
            );
            return Response.json(
              {
                error: error instanceof Error ? error.message : "Gagal mengeksekusi aksi recovery.",
              },
              { status: 400 }
            );
          }
        }

        return Response.json(
          {
            error: "Perintah tidak dikenal. Gunakan ?cmd=approve atau ?cmd=execute.",
          },
          { status: 400 }
        );
      },
      GET: async ({ request, params }: { request: Request; params: { actionId: string } }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        const action = await getRecoveryAction(params.actionId, session.user.id);
        if (!action)
          return Response.json({ error: "Aksi recovery tidak ditemukan." }, { status: 404 });

        return Response.json({ action }, { headers: { "Cache-Control": "private, no-store" } });
      },
    },
  },
});
