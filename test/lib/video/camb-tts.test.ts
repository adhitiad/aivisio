import { afterEach, describe, expect, test, vi } from "vitest";
import { defaultVoiceFor } from "@/lib/video/tts-voices";

const tts = vi.fn();
vi.mock("@camb-ai/sdk", () => ({
  CambClient: class {
    textToSpeech = { tts };
  },
}));

const originalKey = process.env.CAMB_API_KEY;

afterEach(() => {
  tts.mockReset();
  if (originalKey === undefined) delete process.env.CAMB_API_KEY;
  else process.env.CAMB_API_KEY = originalKey;
});

async function loadTts() {
  vi.resetModules();
  return import("@/lib/video/camb-tts");
}

describe("M5 — Camb AI TTS via SDK", () => {
  test("uses Indonesian defaults and returns raw audio bytes", async () => {
    process.env.CAMB_API_KEY = "test-camb-key";
    tts.mockResolvedValue({ arrayBuffer: async () => new Uint8Array(4096).buffer });

    const { synthesizeCambSpeech } = await loadTts();
    const voiceId = defaultVoiceFor("camb");
    const audio = await synthesizeCambSpeech({ transcript: "Selamat datang", voiceId });

    expect(audio.byteLength).toBe(4096);
    expect(tts).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "Selamat datang",
        voice_id: 170619,
        language: "id-id",
        speech_model: "mars-8.1-flash-beta",
        output_configuration: { format: "wav" },
      })
    );
  });

  test("rejects voices outside the frontend catalog", async () => {
    process.env.CAMB_API_KEY = "test-camb-key";
    const { synthesizeCambSpeech } = await loadTts();
    await expect(
      synthesizeCambSpeech({ transcript: "Halo", voiceId: "unknown-voice" })
    ).rejects.toThrow(/tidak dikenali/);
  });

  test("fails clearly when API key is missing", async () => {
    delete process.env.CAMB_API_KEY;
    const { synthesizeCambSpeech } = await loadTts();
    await expect(
      synthesizeCambSpeech({
        transcript: "Halo",
        voiceId: defaultVoiceFor("camb"),
        apiKey: "",
      })
    ).rejects.toThrow(/API key Camb AI belum dikonfigurasi/);
  });
});
