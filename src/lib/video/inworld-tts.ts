/** Inworld TTS via SDK; streaming WAV chunks concatenated into a Buffer. */
import { InworldTTS } from "@inworld/tts";
import { env } from "@/lib/env";
import { isAllowedTtsVoice } from "./tts-voices";

const DEFAULT_VOICE = "Ashley";

export class InworldTtsError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "InworldTtsError";
  }
}

export type InworldTtsInput = {
  transcript: string;
  voiceId: string;
  /** API key dari AiCapability/protected; fallback ke env untuk kompatibilitas. */
  apiKey?: string;
  modelId?: string;
};

export async function synthesizeInworldSpeech(input: InworldTtsInput): Promise<Buffer> {
  const apiKey = input.apiKey !== undefined ? input.apiKey : env.INWORLD_API_KEY;
  if (!apiKey)
    throw new InworldTtsError(
      "API key Inworld belum dikonfigurasi. Isi di /dashboard/providers → Text-to-speech.",
      503
    );
  if (!isAllowedTtsVoice("inworld", input.voiceId))
    throw new InworldTtsError("Voice Inworld tidak dikenali.", 400);

  try {
    const tts = InworldTTS({ apiKey });
    const chunks: Buffer[] = [];
    for await (const chunk of tts.stream({
      text: input.transcript,
      voice: input.voiceId || DEFAULT_VOICE,
      encoding: "WAV",
      sampleRate: 48000,
      ...(input.modelId ? { model: input.modelId } : {}),
    })) {
      chunks.push(Buffer.from(chunk));
    }
    const bytes = Buffer.concat(chunks);
    if (bytes.byteLength < 2000)
      throw new InworldTtsError("Audio Inworld TTS kosong atau terlalu pendek.", 502);
    return bytes;
  } catch (err) {
    if (err instanceof InworldTtsError) throw err;
    const status =
      typeof err === "object" && err !== null && "code" in err
        ? Number((err as { code: unknown }).code) || 502
        : 502;
    throw new InworldTtsError(
      `Inworld TTS gagal (${err instanceof Error ? err.message.slice(0, 160) : "error"}).`,
      status
    );
  }
}
