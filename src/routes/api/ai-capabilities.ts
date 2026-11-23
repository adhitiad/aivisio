import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { db } from "@/lib/db";
import { adminGate } from "@/lib/admin-gate";
import { sameOriginGuard } from "@/lib/security/http";
import { AI_CAPABILITIES } from "@/lib/ai/capabilities";
import { ensureProviderPresets } from "@/lib/ai/provider-seed";
import { encryptProviderApiKey, maskProviderApiKey } from "@/lib/provider-secrets";
import { assertSafeProviderBaseUrl } from "@/lib/provider-security";
import { moduleLogger } from "@/lib/logger";

const log = moduleLogger("ai-capabilities");

const updateSchema = z
  .object({
    capability: z.enum(AI_CAPABILITIES),
    providerKey: z.string().max(80),
    model: z.string().max(200),
    tool: z.string().max(120),
    baseUrl: z.string().max(500),
    apiKey: z.string().max(4096).optional(),
    enabled: z.boolean(),
  })
  .strict();

export const Route = createFileRoute("/api/ai-capabilities")({
  server: {
    handlers: {
      GET: async () => {
        const denied = await adminGate();
        if (denied) return denied;
        try {
          await ensureProviderPresets();
          const rows = await db.aiCapability.findMany({ orderBy: { capability: "asc" } });
          const providers = await db.aiProvider.findMany({
            where: { enabled: true },
            select: {
              key: true,
              label: true,
              availableModels: true,
              model: true,
              chatModel: true,
              apiKey: true,
            },
          });
          return Response.json(
            {
              capabilities: rows.map((r) => ({
                capability: r.capability,
                providerKey: r.providerKey,
                model: r.model,
                tool: r.tool,
                baseUrl: r.baseUrl,
                apiKeyMask: maskProviderApiKey(r.apiKey),
                note: r.note,
                enabled: r.enabled,
                configured: Boolean(
                  r.enabled && r.model && (r.providerKey || (r.baseUrl && r.tool))
                ),
              })),
              providers: providers.map((p) => {
                const listed = Array.isArray(p.availableModels)
                  ? (p.availableModels as unknown[]).filter(
                      (m): m is string => typeof m === "string"
                    )
                  : [];
                return {
                  key: p.key,
                  label: p.label,
                  models: [
                    ...new Set([...listed, p.model, p.chatModel].filter(Boolean)),
                  ] as string[],
                  hasKey: Boolean(p.apiKey),
                };
              }),
            },
            { headers: { "Cache-Control": "no-store" } }
          );
        } catch (err) {
          log.error({ err: String(err).slice(0, 200) }, "GET capability gagal");
          return Response.json({ error: "Gagal memuat kapabilitas AI." }, { status: 500 });
        }
      },

      PUT: async ({ request }: { request: Request }) => {
        const originDenied = sameOriginGuard(request);
        if (originDenied) return originDenied;
        const denied = await adminGate();
        if (denied) return denied;
        try {
          const parsed = updateSchema.safeParse(await request.json());
          if (!parsed.success) {
            return Response.json({ error: "Data kapabilitas tidak valid." }, { status: 400 });
          }
          const input = parsed.data;
          if (input.baseUrl) await assertSafeProviderBaseUrl(input.baseUrl, input.tool || "custom");

          const existing = await db.aiCapability.findUnique({
            where: { capability: input.capability },
            select: { apiKey: true },
          });
          await db.aiCapability.update({
            where: { capability: input.capability },
            data: {
              providerKey: input.providerKey,
              model: input.model.trim(),
              tool: input.tool.trim(),
              baseUrl: input.baseUrl.trim(),
              ...(input.apiKey ? { apiKey: encryptProviderApiKey(input.apiKey) } : {}),
              enabled: input.enabled,
            },
          });
          const row = await db.aiCapability.findUnique({
            where: { capability: input.capability },
          });
          return Response.json({
            ok: true,
            capability: row
              ? {
                  capability: row.capability,
                  providerKey: row.providerKey,
                  model: row.model,
                  tool: row.tool,
                  baseUrl: row.baseUrl,
                  apiKeyMask: maskProviderApiKey(existing?.apiKey ?? row.apiKey),
                  enabled: row.enabled,
                }
              : null,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const invalid =
            /provider base url|external ai|private|reserved|hostname|credentials/i.test(msg);
          return Response.json(
            { error: invalid ? msg.slice(0, 240) : "Gagal menyimpan kapabilitas." },
            { status: invalid ? 400 : 500 }
          );
        }
      },
    },
  },
});
