import { describe, expect, test } from "vitest";
import { youtubeFetchWithRetry } from "@/lib/youtube/http-retry";

function response(status: number) {
  return new Response(null, { status });
}

describe("M2 — bounded YouTube fetch retry", () => {
  test("retries transient 503 and returns the successful response", async () => {
    const delays: number[] = [];
    let calls = 0;
    const result = await youtubeFetchWithRetry(
      async () => {
        calls++;
        return calls < 3 ? response(503) : response(200);
      },
      {
        baseDelayMs: 100,
        sleep: async (ms) => {
          delays.push(ms);
        },
      }
    );

    expect(result.status).toBe(200);
    expect(calls).toBe(3);
    expect(delays).toEqual([100, 200]);
  });

  test("retries 429 but does not retry quota/permission 403", async () => {
    let calls = 0;
    await youtubeFetchWithRetry(
      async () => {
        calls++;
        return calls === 1 ? response(429) : response(200);
      },
      { baseDelayMs: 1, sleep: async () => {} }
    );
    expect(calls).toBe(2);

    const forbiddenCalls = { count: 0 };
    const forbidden = await youtubeFetchWithRetry(
      async () => {
        forbiddenCalls.count++;
        return response(403);
      },
      { baseDelayMs: 1, sleep: async () => {} }
    );
    expect(forbidden.status).toBe(403);
    expect(forbiddenCalls.count).toBe(1);
  });

  test("retries network errors until the attempt limit", async () => {
    let calls = 0;
    await expect(
      youtubeFetchWithRetry(
        async () => {
          calls++;
          throw new TypeError("network down");
        },
        { attempts: 2, baseDelayMs: 1, sleep: async () => {} }
      )
    ).rejects.toThrow("network down");
    expect(calls).toBe(2);
  });

  test("never exceeds the configured attempt count", async () => {
    let calls = 0;
    const result = await youtubeFetchWithRetry(
      async () => {
        calls++;
        return response(500);
      },
      { attempts: 4, baseDelayMs: 1, sleep: async () => {} }
    );
    expect(result.status).toBe(500);
    expect(calls).toBe(4);
  });
});
