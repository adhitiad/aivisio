import { afterEach, describe, expect, test, vi } from "vitest";
import { defaultVoiceFor } from "@/lib/video/tts-voices";

const stream = vi.fn();
vi.mock("@inworld/tts", () => ({
  InworldTTS: () => ({ stream }),
}));

const originalKey = process.env.INWORLD_API_KEY;

afterEach(() => {
  stream.mockReset();
  if (originalKey === undefined) delete process.env.INWORLD_API_KEY;
  else process.env.INWORLD_API_KEY = originalKey;
});

async function loadTts() {
  vi.resetModules();
  return import("@/lib/video/inworld-tts");
}

describe("M5 — Inworld TTS via SDK streaming", () => {
  test("concatenates WAV chunks and returns raw audio", async () => {
    process.env.INWORLD_API_KEY = "test-inworld-key";
    stream.mockImplementation(async function* () {
      yield new Uint8Array(2048);
      yield new Uint8Array(2048);
    });

    const { synthesizeInworldSpeech } = await loadTts();
    const voiceId = defaultVoiceFor("inworld");
    const audio = await synthesizeInworldSpeech({ transcript: "Selamat datang", voiceId });

    expect(audio.byteLength).toBe(4096);
    expect(stream).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "Selamat datang",
        voice: "Ashley",
        encoding: "WAV",
        sampleRate: 48000,
      })
    );
  });

  test("rejects voices outside the frontend catalog", async () => {
    process.env.INWORLD_API_KEY = "test-inworld-key";
    const { synthesizeInworldSpeech } = await loadTts();
    await expect(
      synthesizeInworldSpeech({ transcript: "Halo", voiceId: "unknown-voice" })
    ).rejects.toThrow(/tidak dikenali/);
  });

  test("fails clearly when API key is missing", async () => {
    delete process.env.INWORLD_API_KEY;
    const { synthesizeInworldSpeech } = await loadTts();
    await expect(
      synthesizeInworldSpeech({
        transcript: "Halo",
        voiceId: defaultVoiceFor("inworld"),
        apiKey: "",
      })
    ).rejects.toThrow(/API key Inworld belum dikonfigurasi/);
  });
});
