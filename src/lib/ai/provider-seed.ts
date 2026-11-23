import { db } from "@/lib/db";
import { PROVIDER_PRESETS } from "./providers";
import { AI_CAPABILITIES } from "./capabilities";
import { moduleLogger } from "@/lib/logger";

const log = moduleLogger("ai-provider-seed");

/**
 * Rekomendasi awal kapabilitas — semua dari provider aktif, TANPA Z.AI.
 * User bisa mengubahnya lewat /dashboard/providers.
 */
const CAPABILITY_SEED: Record<string, { providerKey: string; model: string; tool: string }> = {
  chat: {
    providerKey: "nvidia",
    model: "nvidia/nemotron-3.5-bolt-e4b",
    tool: "nvidia",
  },
  vision: {
    providerKey: "openrouter",
    model: "nvidia/nemotron-3.5-super-vl:free",
    tool: "openrouter",
  },
  image: {
    providerKey: "openrouter",
    model: "recraft/recraft-v4.1-flash-v2:free",
    tool: "openrouter",
  },
  video: { providerKey: "nvidia", model: "nvidia/nemotron-3.5-super-vl-120b-a12b", tool: "nvidia" },
  tts: { providerKey: "", model: "", tool: "" },
  research: { providerKey: "nvidia", model: "nvidia/nemotron-3.5-bolt-e4b", tool: "nvidia" },
};

/** Pastikan tabel AiCapability punya satu baris per fungsi AI. */
async function ensureCapabilities() {
  for (const capability of AI_CAPABILITIES) {
    const existing = await db.aiCapability.findUnique({ where: { capability } });
    if (existing) continue;
    const seed = CAPABILITY_SEED[capability] ?? { providerKey: "", model: "", tool: "" };
    await db.aiCapability.create({
      data: { capability, ...seed, enabled: Boolean(seed.providerKey || seed.tool) },
    });
  }
  // Z.AI tidak dipakai lagi — hapus baris lama bila masih ada.
  await db.aiProvider.deleteMany({ where: { key: "zai-bawaan" } });
}

/** Pastikan semua preset ada di DB dan field model-nya sesuai preset terbaru. */
export async function ensureProviderPresets(): Promise<number> {
  await ensureCapabilities();
  const existing = await db.aiProvider.findMany({ select: { key: true } });
  const have = new Set(existing.map((row) => row.key));
  const missing = PROVIDER_PRESETS.filter((preset) => !have.has(preset.key));
  const anyActive = await db.aiProvider.findFirst({ where: { active: true } });

  if (missing.length > 0) {
    await db.aiProvider.createMany({
      data: missing.map((preset) => ({
        key: preset.key,
        label: preset.label,
        baseUrl: preset.baseUrl,
        model: preset.model,
        chatModel: preset.chatModel ?? "",
        visionModel: preset.visionModel ?? "",
        availableModels: preset.availableModels ?? [],
        note: preset.note ?? null,
        sortOrder: preset.sortOrder,
        enabled: false,
        active: !anyActive && preset.key === "openrouter",
      })),
      skipDuplicates: true,
    });
  }

  // Migrasi data: preset lama dapat field model baru dari kode.
  for (const preset of PROVIDER_PRESETS) {
    const needsMigration =
      preset.chatModel || preset.visionModel || (preset.availableModels?.length ?? 0) > 0;
    if (!needsMigration) continue;
    const row = await db.aiProvider.findUnique({
      where: { key: preset.key },
      select: { chatModel: true, availableModels: true },
    });
    if (!row) continue;
    const available = Array.isArray(row.availableModels) ? row.availableModels.length : 0;
    if (row.chatModel === "" && available === 0) {
      await db.aiProvider.update({
        where: { key: preset.key },
        data: {
          chatModel: preset.chatModel ?? "",
          visionModel: preset.visionModel ?? "",
          availableModels: preset.availableModels ?? [],
        },
      });
    }
  }

  if (missing.length > 0) log.info({ seeded: missing.length }, "preset provider ditambahkan");
  return missing.length;
}
