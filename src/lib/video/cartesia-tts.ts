/**
 * Cartesia TTS via raw HTTP POST. No SDK, no response JSON parsing:
 * the API returns raw WAV bytes.
 */
const CARTESIA_TTS_URL = "https://api.cartesia.ai/tts/bytes";
const CARTESIA_VERSION = "2026-08-14";
import { isAllowedTtsVoice } from "./tts-voices";
import { env } from "@/lib/env";

export type CartesiaTtsInput = {
  transcript: string;
  voiceId: string;
  /** API key dari AiCapability/protected; fallback ke env untuk kompatibilitas. */
  apiKey?: string;
  modelId?: string;
  speed?: number;
  volume?: number;
  emotion?: "excited" | "neutral" | "calm" | "happy" | "sad" | "angry";
};

export class CartesiaTtsError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "CartesiaTtsError";
  }
}

export async function synthesizeCartesiaSpeech(input: CartesiaTtsInput): Promise<Buffer> {
  const apiKey = input.apiKey !== undefined ? input.apiKey : env.CARTESIA_API_KEY;
  if (!apiKey)
    throw new CartesiaTtsError(
      "API key Cartesia belum dikonfigurasi. Isi di /dashboard/providers → Text-to-speech.",
      503
    );
  if (!isAllowedTtsVoice("cartesia", input.voiceId)) {
    throw new CartesiaTtsError("Voice Cartesia tidak dikenali.", 400);
  }

  const response = await fetch(CARTESIA_TTS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
      "Cartesia-Version": CARTESIA_VERSION,
    },
    body: JSON.stringify({
      model_id: input.modelId ?? "sonic-3.6",
      transcript: input.transcript,
      voice: input.voiceId,
      output_format: {
        container: "wav",
        encoding: "pcm_s16le",
        sample_rate: 24000,
      },
      generation_config: {
        speed: input.speed ?? 1,
        volume: input.volume ?? 1,
        emotion: input.emotion ?? "excited",
      },
    }),
  });

  if (!response.ok) {
    throw new CartesiaTtsError(`Cartesia TTS gagal (HTTP ${response.status}).`, response.status);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength < 2000) {
    throw new CartesiaTtsError("Audio Cartesia TTS kosong atau terlalu pendek.", 502);
  }
  return bytes;
}
