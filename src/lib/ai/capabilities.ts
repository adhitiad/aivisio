/**
 * Pusat konfigurasi semua kapabilitas AI.
 *
 * Satu baris AiCapability per fungsi AI (chat/vision/image/video/tts/research).
 * Bila capability tidak aktif atau kosong -> error jelas. Tidak ada fallback
 * diam-diam ke Z.AI atau provider bawaan.
 */
import { db } from "@/lib/db";
import { decryptProviderApiKey } from "@/lib/provider-secrets";
import { assertSafeProviderBaseUrl } from "@/lib/provider-security";

export const AI_CAPABILITIES = ["chat", "vision", "image", "video", "tts", "research"] as const;
export type AiCapability = (typeof AI_CAPABILITIES)[number];

export type ResolvedCapability = {
  capability: AiCapability;
  providerKey: string;
  label: string;
  model: string;
  tool: string;
  baseUrl: string;
  apiKey: string;
  configured: boolean;
};

const LABELS: Record<AiCapability, string> = {
  chat: "Teks / Chat",
  vision: "Vision / Gambar",
  image: "Image generation",
  video: "Video generation",
  tts: "Text-to-speech",
  research: "Riset web",
};

export function capabilityLabel(capability: AiCapability): string {
  return LABELS[capability];
}

export class AiCapabilityError extends Error {
  constructor(
    message: string,
    readonly capability: AiCapability
  ) {
    super(message);
    this.name = "AiCapabilityError";
  }
}

/** Ambil konfigurasi capability. Tidak melempar — cek `configured`. */
export async function resolveCapability(capability: AiCapability): Promise<ResolvedCapability> {
  const row = await db.aiCapability.findUnique({ where: { capability } });
  if (!row || !row.enabled) {
    return {
      capability,
      providerKey: "",
      label: LABELS[capability],
      model: "",
      tool: "",
      baseUrl: "",
      apiKey: "",
      configured: false,
    };
  }

  // Jika menunjuk ke AiProvider, ambil kredensial & model dari sana.
  if (row.providerKey) {
    const provider = await db.aiProvider.findUnique({ where: { key: row.providerKey } });
    if (!provider || !provider.enabled) {
      return {
        capability,
        providerKey: row.providerKey,
        label: provider?.label ?? row.providerKey,
        model: row.model,
        tool: row.tool,
        baseUrl: "",
        apiKey: "",
        configured: false,
      };
    }
    return {
      capability,
      providerKey: row.providerKey,
      label: provider.label,
      model: row.model || provider.chatModel || provider.model,
      tool: row.tool || provider.key,
      baseUrl: provider.baseUrl,
      apiKey: decryptProviderApiKey(provider.apiKey),
      configured: Boolean(provider.baseUrl && (row.model || provider.chatModel || provider.model)),
    };
  }

  // Mode input manual: pakai field di AiCapability sendiri.
  const baseUrl = row.baseUrl.trim();
  if (baseUrl) await assertSafeProviderBaseUrl(baseUrl, row.tool || capability);
  return {
    capability,
    providerKey: "",
    label: row.tool || LABELS[capability],
    model: row.model,
    tool: row.tool,
    baseUrl,
    apiKey: row.apiKey ? decryptProviderApiKey(row.apiKey) : "",
    configured: Boolean(baseUrl && row.model),
  };
}

/** Alias untuk pipeline/worker. */
export const getCapabilityConfig = requireCapabilityCompat;
export async function requireCapabilityCompat(
  capability: AiCapability
): Promise<ResolvedCapability> {
  return requireCapability(capability);
}

/** Versi ketat untuk dipakai pipeline — melempar bila belum dikonfigurasi. */
export async function requireCapability(capability: AiCapability): Promise<ResolvedCapability> {
  const resolved = await resolveCapability(capability);
  if (!resolved.configured) {
    throw new AiCapabilityError(
      `Kapabilitas AI "${LABELS[capability]}" belum dikonfigurasi. ` +
        `Buka /dashboard/providers untuk memilih provider & model atau mengisi manual.`,
      capability
    );
  }
  return resolved;
}
