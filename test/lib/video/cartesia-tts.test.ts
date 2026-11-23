import { afterEach, describe, expect, test, vi } from "vitest";
import { defaultVoiceFor } from "@/lib/video/tts-voices";

const VOICE_ID = defaultVoiceFor("cartesia");

const originalFetch = globalThis.fetch;
const originalKey = process.env.CARTESIA_API_KEY;

async function loadTts() {
  vi.resetModules();
  return import("@/lib/video/cartesia-tts");
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.unstubAllGlobals();
  if (originalKey === undefined) delete process.env.CARTESIA_API_KEY;
  else process.env.CARTESIA_API_KEY = originalKey;
});

describe("M5 — Cartesia TTS over raw HTTP", () => {
  test("sends the exact required headers and body, and returns raw bytes", async () => {
    process.env.CARTESIA_API_KEY = "test-key";
    let captured: { url: string; init: RequestInit } | null = null;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      captured = { url, init };
      return new Response(new Uint8Array(4096), { status: 200 });
    });

    const { synthesizeCartesiaSpeech } = await loadTts();
    const audio = await synthesizeCartesiaSpeech({
      transcript: "Halo dunia",
      voiceId: VOICE_ID,
    });

    expect(audio.byteLength).toBe(4096);
    expect(captured).not.toBeNull();
    expect(captured!.url).toBe("https://api.cartesia.ai/tts/bytes");
    const headers = captured!.init.headers as Record<string, string>;
    expect(headers).toMatchObject({
      "Content-Type": "application/json",
      "X-API-Key": "test-key",
      "Cartesia-Version": "2026-08-14",
    });
    expect(captured!.init.method).toBe("POST");
    const body = JSON.parse(String(captured!.init.body));
    expect(body).toMatchObject({
      model_id: "sonic-3.6",
      transcript: "Halo dunia",
      output_format: {
        container: "wav",
        encoding: "pcm_s16le",
        sample_rate: 24000,
      },
      generation_config: { speed: 1, volume: 1, emotion: "excited" },
    });
  });

  test("fails clearly when API key is missing", async () => {
    process.env.CARTESIA_API_KEY = "";
    const { synthesizeCartesiaSpeech } = await loadTts();
    await expect(
      synthesizeCartesiaSpeech({ transcript: "Halo", voiceId: VOICE_ID })
    ).rejects.toThrow(/API key Cartesia belum dikonfigurasi/);
  });

  test("does not parse error responses as audio", async () => {
    process.env.CARTESIA_API_KEY = "test-key";
    vi.stubGlobal("fetch", async () => new Response("forbidden", { status: 403 }));
    const { synthesizeCartesiaSpeech } = await loadTts();
    await expect(
      synthesizeCartesiaSpeech({ transcript: "Halo", voiceId: VOICE_ID })
    ).rejects.toThrow(/Cartesia TTS gagal/);
  });
});
