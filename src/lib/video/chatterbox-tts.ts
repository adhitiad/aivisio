/**
 * Chatterbox-TTS-Indonesian (grandhigh) sebagai TTS cadangan terakhir.
 * Inferensi memakai Gradio Space publik resmi yang menjalankan model tersebut
 * di CPU HF — tidak ada bobot 5 GB yang disimpan di repo ini.
 */
import { env } from "@/lib/env";
import { isAllowedTtsVoice } from "./tts-voices";

const DEFAULT_SPACE = "https://alstears-chatterbox-id-clone-api.hf.space";
const API_NAME = "clone_voice";

const GRADIO_MIME = "application/json";

export class ChatterboxTtsError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ChatterboxTtsError";
  }
}

export type ChatterboxTtsInput = {
  transcript: string;
  voiceId: string;
  timeoutMs?: number;
  baseUrl?: string;
};

/** Kirim teks ke Space, tunggu event selesai, unduh WAV, return bytes. */
export async function synthesizeChatterboxSpeech(input: ChatterboxTtsInput): Promise<Buffer> {
  if (!isAllowedTtsVoice("chatterbox", input.voiceId))
    throw new ChatterboxTtsError("Voice Chatterbox tidak dikenali.", 400);

  const base = (input.baseUrl || env.CHATTERBOX_SPACE_URL || DEFAULT_SPACE).replace(/\/+$/, "");
  const timeoutMs = input.timeoutMs ?? 240_000;

  try {
    const call = await fetch(`${base}/gradio_api/call/${API_NAME}`, {
      method: "POST",
      headers: { "Content-Type": GRADIO_MIME },
      body: JSON.stringify({ data: [input.transcript.slice(0, 2000), null, ""] }),
      signal: AbortSignal.timeout(30_000),
      redirect: "error",
    });
    if (!call.ok) throw new Error(`HTTP ${call.status} saat mengirim tugas Chatterbox`);
    const { event_id } = (await call.json()) as { event_id?: string };
    if (!event_id) throw new Error("Space Chatterbox tidak mengembalikan event_id.");

    const stream = await fetch(`${base}/gradio_api/call/${API_NAME}/${event_id}`, {
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error",
    });
    if (!stream.ok) throw new Error(`HTTP ${stream.status} saat menunggu hasil Chatterbox`);
    const sse = await stream.text();
    if (sse.includes("event: error") || sse.includes("event: exception"))
      throw new Error("Space Chatterbox melaporkan error saat sintesis.");

    const urls = [...sse.matchAll(/"url":"(https?:[^"]+\.wav)"/g)].map((m) => m[1]);
    const audioUrl = urls.at(-1);
    if (!audioUrl) throw new Error("Space Chatterbox tidak mengembalikan URL audio.");

    const audio = await fetch(audioUrl, {
      signal: AbortSignal.timeout(120_000),
      redirect: "error",
    });
    if (!audio.ok) throw new Error(`HTTP ${audio.status} saat mengunduh audio Chatterbox`);
    const bytes = Buffer.from(await audio.arrayBuffer());
    if (bytes.byteLength < 2000)
      throw new ChatterboxTtsError("Audio Chatterbox kosong atau terlalu pendek.", 502);
    return bytes;
  } catch (err) {
    if (err instanceof ChatterboxTtsError) throw err;
    throw new ChatterboxTtsError(
      `Chatterbox TTS gagal: ${err instanceof Error ? err.message.slice(0, 200) : "error"}.`,
      502
    );
  }
}
