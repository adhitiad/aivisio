/**
 * Pintu masuk tunggal untuk semua generasi AI.
 *
 * Setiap fungsi (chat, vision, image, video, tts, research) mengambil
 * provider + model dari tabel AiCapability yang dikonfigurasi di
 * /dashboard/providers. Tidak ada fallback ke Z.AI.
 */
import { getPreset } from "./providers";
import {
  requireCapability,
  resolveCapability,
  type AiCapability,
  type ResolvedCapability,
} from "./capabilities";
import { moduleLogger } from "@/lib/logger";
import { assertSafeProviderBaseUrl } from "@/lib/provider-security";

const log = moduleLogger("ai-router");

export type ChatMsg = {
  role: "system" | "user" | "assistant";
  content: string;
};

function endpoint(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

function authHeaders(cap: ResolvedCapability, extraHeaderName?: string): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (cap.apiKey) {
    headers.Authorization = `Bearer ${cap.apiKey}`;
    if (extraHeaderName) headers[extraHeaderName] = cap.apiKey;
  }
  return headers;
}

function extraHeader(providerKey: string): string | undefined {
  return getPreset(providerKey)?.extraHeaderName;
}

/**
 * Model reasoning (mis. NVIDIA Nemotron VL `enable_thinking`) mengirim teks
 * di `reasoning_content`, bukan `content`, dan sering butuh streaming.
 * Deteksi dari nama model agar provider lain tetap memakai jalur lama.
 */
function isReasoningModel(cap: ResolvedCapability): boolean {
  const model = cap.model.toLowerCase();
  return (
    model.includes("nemotron-3.5-super-vl") ||
    model.includes("nemotron-3-nano-omni") ||
    model.includes("nemotron-3.5-lightning") ||
    model.includes("-reasoning") ||
    model.includes("step-5-preview") ||
    model.includes("kimi-k3.1")
  );
}

type ChatPayload = {
  choices?: Array<{
    message?: { content?: string | null; reasoning_content?: string | null };
    delta?: { content?: string | null; reasoning_content?: string | null };
  }>;
  error?: { message?: string };
};

/** Kumpulkan teks dari respons non-stream maupun SSE streaming. */
async function readChatResponse(res: Response, streaming: boolean): Promise<string> {
  if (!streaming) {
    const data = (await res.json()) as ChatPayload;
    const message = data.choices?.[0]?.message;
    return (message?.content || message?.reasoning_content || "").trim();
  }

  const text = await res.text();
  let content = "";
  let reasoning = "";
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const raw = line.slice(5).trim();
    if (raw === "[DONE]") break;
    try {
      const chunk = JSON.parse(raw) as ChatPayload;
      const delta = chunk.choices?.[0]?.delta;
      if (delta?.content) content += delta.content;
      if (delta?.reasoning_content) reasoning += delta.reasoning_content;
    } catch {
      // baris SSE non-JSON diabaikan
    }
  }
  return (content || reasoning).trim();
}

/** Chat OpenAI-compatible via capability `chat`. */
async function chatViaCapability(
  cap: ResolvedCapability,
  messages: ChatMsg[],
  timeoutMs: number
): Promise<string> {
  const safeBaseUrl = await assertSafeProviderBaseUrl(
    cap.baseUrl,
    cap.tool || cap.providerKey || "chat"
  );
  const reasoning = isReasoningModel(cap);
  const res = await fetch(endpoint(safeBaseUrl, "/chat/completions"), {
    method: "POST",
    headers: authHeaders(cap, extraHeader(cap.providerKey)),
    body: JSON.stringify({
      model: cap.model,
      messages,
      stream: reasoning,
      ...(reasoning ? { chat_template_kwargs: { enable_thinking: true }, seed: 42 } : {}),
    }),
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "error",
  });
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`HTTP ${res.status} dari ${cap.label}: ${body}`);
  }
  const content = await readChatResponse(res, reasoning);
  if (!content) throw new Error(`Respons kosong dari ${cap.label}`);
  return content;
}

/** Analisis GAMBAR via capability `vision` (payload image_url data URL). */
export async function visionComplete(input: {
  prompt: string;
  imageBase64: string;
  timeoutMs?: number;
}): Promise<string> {
  const cap = await requireCapability("vision");
  const safeBaseUrl = await assertSafeProviderBaseUrl(
    cap.baseUrl,
    cap.tool || cap.providerKey || "vision"
  );
  const reasoning = isReasoningModel(cap);
  const res = await fetch(endpoint(safeBaseUrl, "/chat/completions"), {
    method: "POST",
    headers: authHeaders(cap, extraHeader(cap.providerKey)),
    body: JSON.stringify({
      model: cap.model,
      stream: reasoning,
      temperature: 0,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: input.prompt },
            { type: "image_url", image_url: { url: `data:image/png;base64,${input.imageBase64}` } },
          ],
        },
      ],
      ...(reasoning ? { chat_template_kwargs: { enable_thinking: true }, seed: 42 } : {}),
    }),
    signal: AbortSignal.timeout(input.timeoutMs ?? 60_000),
    redirect: "error",
  });
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`HTTP ${res.status} dari ${cap.label}: ${body}`);
  }
  const content = await readChatResponse(res, reasoning);
  if (!content) throw new Error(`Respons vision kosong dari ${cap.label}`);
  return content;
}

export type ImageGenResult = { base64: string; provider: string; model: string };

/** Generasi GAMBAR via capability `image` (/images/generations). */
export async function generateImage(
  prompt: string,
  size = "1344x768",
  opts?: { timeoutMs?: number }
): Promise<ImageGenResult> {
  const cap = await requireCapability("image");
  const safeBaseUrl = await assertSafeProviderBaseUrl(
    cap.baseUrl,
    cap.tool || cap.providerKey || "image"
  );
  const res = await fetch(endpoint(safeBaseUrl, "/images/generations"), {
    method: "POST",
    headers: authHeaders(cap, extraHeader(cap.providerKey)),
    body: JSON.stringify({ prompt, size, n: 1, response_format: "b64_json" }),
    signal: AbortSignal.timeout(opts?.timeoutMs ?? 120_000),
    redirect: "error",
  });
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`HTTP ${res.status} dari ${cap.label}: ${body}`);
  }
  const data = (await res.json()) as { data?: Array<{ b64_json?: string; base64?: string }> };
  const base64 = data.data?.[0]?.b64_json ?? data.data?.[0]?.base64;
  if (!base64) throw new Error(`Provider ${cap.label} tidak mengembalikan gambar.`);
  return { base64, provider: cap.tool || cap.providerKey, model: cap.model };
}

/** Chat teks via capability `chat`. */
export async function chatComplete(
  messages: ChatMsg[],
  opts?: { timeoutMs?: number }
): Promise<string> {
  const cap = await requireCapability("chat");
  const timeoutMs = opts?.timeoutMs ?? 180_000;
  const t0 = Date.now();
  try {
    const content = await chatViaCapability(cap, messages, timeoutMs);
    log.info(
      { provider: cap.tool || cap.providerKey, model: cap.model, latencyMs: Date.now() - t0 },
      "chat selesai"
    );
    return content;
  } catch (err) {
    log.error(
      {
        provider: cap.tool || cap.providerKey,
        latencyMs: Date.now() - t0,
        err: err instanceof Error ? err.message.slice(0, 200) : String(err),
      },
      "chat gagal"
    );
    throw err;
  }
}

/** Konfigurasi capability untuk dipakai worker/pipeline (video, tts, research). */
export async function getCapabilityConfig(capability: AiCapability) {
  return requireCapability(capability);
}

/** Daftar status semua capability untuk UI. */
export async function listCapabilities() {
  const rows = await Promise.all(
    (["chat", "vision", "image", "video", "tts", "research"] as AiCapability[]).map(
      resolveCapability
    )
  );
  return rows;
}

/** Uji koneksi sebuah provider: chat ping kecil via capability `chat`. */
export async function testProvider(row: {
  key: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}): Promise<{
  ok: boolean;
  latencyMs: number;
  sample?: string;
  error?: string;
}> {
  const t0 = Date.now();
  const cap: ResolvedCapability = {
    capability: "chat",
    providerKey: row.key,
    label: getPreset(row.key)?.label ?? row.key,
    model: row.model,
    tool: row.key,
    baseUrl: row.baseUrl,
    apiKey: row.apiKey,
    configured: true,
  };
  try {
    const sample = (
      await chatViaCapability(cap, [{ role: "user", content: "Balas HANYA satu kata: OK" }], 20_000)
    )
      .trim()
      .slice(0, 40);
    return { ok: true, latencyMs: Date.now() - t0, sample };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, latencyMs: Date.now() - t0, error: msg.slice(0, 300) };
  }
}
