import { afterAll, afterEach, describe, expect, test, vi } from "vitest";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

const originalFetch = globalThis.fetch;

afterEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("router — reasoning model streaming + reasoning_content", () => {
  test("accumulates reasoning_content deltas when content is null", async () => {
    const sse = [
      'data: {"choices":[{"delta":{"reasoning_content":"Ber"}}]}',
      'data: {"choices":[{"delta":{"reasoning_content":"pikir"}}]}',
      'data: {"choices":[{"delta":{"content":"OK"}}]}',
      "data: [DONE]",
      "",
    ].join("\n");
    fetchMock.mockResolvedValue({ ok: true, text: async () => sse, json: async () => ({}) });

    const { chatComplete } = await import("@/lib/ai/router");
    const { db } = await import("@/lib/db");
    const before = await db.aiCapability.findUnique({
      where: { capability: "chat" },
      select: { model: true },
    });
    await db.aiCapability.update({
      where: { capability: "chat" },
      data: { model: "nvidia/nemotron-3.5-super-vl-120b-a12b" },
    });
    try {
      const out = await chatComplete([{ role: "user", content: "Halo" }], { timeoutMs: 5000 });
      expect(out).toBe("OK");
      const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
      expect(body.stream).toBe(true);
      expect(body.chat_template_kwargs).toEqual({ enable_thinking: true });
    } finally {
      if (before?.model)
        await db.aiCapability.update({
          where: { capability: "chat" },
          data: { model: before.model },
        });
    }
  });
});

// Restore real fetch after the suite module is done.
afterAll(() => vi.stubGlobal("fetch", originalFetch));
