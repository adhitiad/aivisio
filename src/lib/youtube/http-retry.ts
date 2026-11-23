/**
 * Bounded retry untuk fetch Google/YouTube yang bersifat read-only.
 * Tidak retry 4xx (termasuk kuota/permission), hanya network/timeout, 429, dan 5xx.
 */
export type YoutubeFetchRetryOptions = {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
};

const DEFAULT_ATTEMPTS = 3;
const DEFAULT_BASE_DELAY_MS = 250;
const DEFAULT_MAX_DELAY_MS = 2_000;

function isRetryableStatus(status: number) {
  return status === 429 || status >= 500;
}

export async function youtubeFetchWithRetry(
  request: () => Promise<Response>,
  options: YoutubeFetchRetryOptions = {}
): Promise<Response> {
  const attempts = Math.max(1, Math.min(options.attempts ?? DEFAULT_ATTEMPTS, 5));
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS);
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await request();
      if (!isRetryableStatus(response.status) || attempt === attempts) return response;
      lastError = new Error(`YouTube API transient status ${response.status}`);
    } catch (error) {
      lastError = error;
      if (attempt === attempts) throw error;
    }

    const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
    await sleep(delay);
  }

  throw lastError instanceof Error ? lastError : new Error("YouTube API retry exhausted");
}
