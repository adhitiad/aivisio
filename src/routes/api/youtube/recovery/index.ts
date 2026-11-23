import type { InputJsonValue } from "@prisma/client/runtime/client";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { moduleLogger } from "@/lib/logger";
import {
  createRecoveryAction,
  listRecoveryActions,
  isAllowedRecoveryAction,
} from "@/lib/youtube/recovery-guard";

const log = moduleLogger("youtube-recovery-api");

const CreateRecoveryBody = z.object({
  action: z.string().refine(isAllowedRecoveryAction, {
    message: "Aksi recovery tidak diizinkan",
  }),
  dryRun: z.boolean().default(true),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export const Route = createFileRoute("/api/youtube/recovery/")({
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

        const actions = await listRecoveryActions(session.user.id, {
          take,
          cursor,
        });
        return Response.json({ actions }, { headers: { "Cache-Control": "private, no-store" } });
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

        const parsed = CreateRecoveryBody.safeParse(body);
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
          const action = await createRecoveryAction({
            userId: session.user.id,
            action: parsed.data.action,
            dryRun: parsed.data.dryRun,
            requestedBy: session.user.id,
            payload: parsed.data.payload as unknown as InputJsonValue,
          });
          return Response.json({ action }, { status: 201 });
        } catch (error) {
          log.error(
            {
              userId: session.user.id,
              error: error instanceof Error ? error.message : "unknown",
            },
            "Create recovery action failed"
          );
          return Response.json(
            {
              error: error instanceof Error ? error.message : "Gagal membuat aksi recovery.",
            },
            { status: 400 }
          );
        }
      },
    },
  },
});
