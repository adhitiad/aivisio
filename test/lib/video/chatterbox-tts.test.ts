import { afterAll, afterEach, describe, expect, test, vi } from "vitest";

const call = vi.fn();
const stream = vi.fn();
const download = vi.fn();

vi.mock("@/lib/env", () => ({ env: { CHATTERBOX_SPACE_URL: "" } }));
vi.stubGlobal("fetch", (url: string) => {
  if (url.includes("/gradio_api/call/clone_voice/")) return stream();
  if (url.includes(".wav")) return download();
  return call();
});

const originalFetch = globalThis.fetch;

afterEach(() => {
  call.mockReset();
  stream.mockReset();
  download.mockReset();
  vi.stubGlobal("fetch", (url: string) => {
    if (url.includes("/gradio_api/call/clone_voice/")) return stream();
    if (url.includes(".wav")) return download();
    return call();
  });
});

afterAll(() => vi.stubGlobal("fetch", originalFetch));

describe("M5 — Chatterbox Indonesian TTS fallback", () => {
  test("calls Gradio space, waits for event, returns WAV bytes", async () => {
    call.mockResolvedValue({
      ok: true,
      json: async () => ({ event_id: "abc" }),
    });
    stream.mockResolvedValue({
      ok: true,
      text: async () => 'event: complete\ndata: [{"url":"https://hf.space/file/out.wav"}]\n\n',
    });
    download.mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array(4096).buffer });

    const { synthesizeChatterboxSpeech } = await import("@/lib/video/chatterbox-tts");
    const audio = await synthesizeChatterboxSpeech({ transcript: "Halo", voiceId: "default" });
    expect(audio.byteLength).toBe(4096);
    expect(call).toHaveBeenCalledTimes(1);
    expect(stream).toHaveBeenCalledTimes(1);
  });

  test("rejects unknown voice", async () => {
    const { synthesizeChatterboxSpeech } = await import("@/lib/video/chatterbox-tts");
    await expect(
      synthesizeChatterboxSpeech({ transcript: "Halo", voiceId: "nope" })
    ).rejects.toThrow(/tidak dikenali/);
  });
});
