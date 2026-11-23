/** Camb AI TTS via SDK; response is raw WAV bytes. */
import { CambApi, CambClient } from "@camb-ai/sdk";
import { env } from "@/lib/env";
import { isAllowedTtsVoice } from "./tts-voices";

const DEFAULT_MODEL: CambApi.CreateStreamTtsRequestPayload.SpeechModel = "mars-8.1-flash-beta";
const DEFAULT_LANGUAGE: CambApi.CreateStreamTtsRequestPayload.Language = "id-id";
const DEFAULT_VOICE_ID = 170619;

export class CambTtsError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "CambTtsError";
  }
}

export type CambTtsInput = {
  transcript: string;
  voiceId: string;
  /** API key dari AiCapability/protected; fallback ke env untuk kompatibilitas. */
  apiKey?: string;
  modelId?: CambApi.CreateStreamTtsRequestPayload.SpeechModel;
  language?: CambApi.CreateStreamTtsRequestPayload.Language;
};

export async function synthesizeCambSpeech(input: CambTtsInput): Promise<Buffer> {
  const apiKey = input.apiKey !== undefined ? input.apiKey : env.CAMB_API_KEY;
  if (!apiKey)
    throw new CambTtsError(
      "API key Camb AI belum dikonfigurasi. Isi di /dashboard/providers → Text-to-speech.",
      503
    );
  if (!isAllowedTtsVoice("camb", input.voiceId))
    throw new CambTtsError("Voice Camb AI tidak dikenali.", 400);

  const client = new CambClient({ apiKey });
  try {
    const response = await client.textToSpeech.tts({
      text: input.transcript,
      voice_id: Number(input.voiceId) || DEFAULT_VOICE_ID,
      language: (input.language ??
        DEFAULT_LANGUAGE) as CambApi.CreateStreamTtsRequestPayload.Language,
      speech_model: input.modelId ?? DEFAULT_MODEL,
      output_configuration: { format: "wav" },
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength < 2000)
      throw new CambTtsError("Audio Camb AI TTS kosong atau terlalu pendek.", 502);
    return bytes;
  } catch (err) {
    if (err instanceof CambTtsError) throw err;
    const status =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number((err as { statusCode: unknown }).statusCode)
        : 502;
    throw new CambTtsError(`Camb AI TTS gagal (HTTP ${status}).`, status);
  }
}
