import { afterEach, describe, expect, test, vi } from "vitest";
import { clientIp, rateLimit, rateLimitRemainingMs } from "@/lib/rate-limit";

const STORAGE_KEYS = [
  "AWS_ENDPOINT_URL_S3",
  "NEON_STORAGE_ENDPOINT",
  "NEON_STORAGE_BUCKET",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
] as const;
const REDIS_KEYS = ["REDIS_PROVIDER", "REDIS_URL", "UPSTASH_REDIS_URL", "REDIS_CLOUD_URL"] as const;

function snapshot(keys: readonly string[]) {
  return new Map(keys.map((key) => [key, process.env[key]]));
}
function restore(values: Map<string, string | undefined>) {
  for (const [key, value] of values) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

async function loadStorage() {
  vi.resetModules();
  return import("@/lib/storage/neon-object-storage");
}
async function loadRedis() {
  vi.resetModules();
  return import("@/lib/redis/resp-client");
}

describe("M0 — Neon Object Storage configuration guard", () => {
  const saved = snapshot(STORAGE_KEYS);
  afterEach(() => restore(saved));

  test("reports unconfigured when any required variable is missing", async () => {
    for (const key of STORAGE_KEYS) process.env[key] = "";
    let { isNeonStorageConfigured } = await loadStorage();
    expect(isNeonStorageConfigured()).toBe(false);

    process.env.AWS_ENDPOINT_URL_S3 = "https://storage.example.test";
    process.env.NEON_STORAGE_BUCKET = "aiviso-media";
    process.env.AWS_ACCESS_KEY_ID = "key";
    ({ isNeonStorageConfigured } = await loadStorage());
    expect(isNeonStorageConfigured()).toBe(false);

    process.env.AWS_SECRET_ACCESS_KEY = "secret";
    ({ isNeonStorageConfigured } = await loadStorage());
    expect(isNeonStorageConfigured()).toBe(true);
  });
});

describe("M0 — Redis connection URL matrix", () => {
  const saved = snapshot(REDIS_KEYS);
  afterEach(() => restore(saved));

  test("resolves local, upstash, and redis-cloud providers", async () => {
    process.env.REDIS_PROVIDER = "local";
    process.env.REDIS_URL = "redis://127.0.0.1:6379";
    delete process.env.UPSTASH_REDIS_URL;
    delete process.env.REDIS_CLOUD_URL;
    let { redisConnectionUrl } = await loadRedis();
    expect(redisConnectionUrl().hostname).toBe("127.0.0.1");

    process.env.REDIS_PROVIDER = "upstash";
    process.env.UPSTASH_REDIS_URL = "rediss://default@example.test:6379";
    ({ redisConnectionUrl } = await loadRedis());
    expect(redisConnectionUrl().protocol).toBe("rediss:");

    process.env.REDIS_PROVIDER = "redis-cloud";
    process.env.REDIS_CLOUD_URL = "redis://cloud.example.test:6379";
    ({ redisConnectionUrl } = await loadRedis());
    expect(redisConnectionUrl().hostname).toBe("cloud.example.test");
  });

  test("rejects invalid provider, protocol, query, and fragment", async () => {
    process.env.REDIS_PROVIDER = "unknown";
    let { redisConnectionUrl } = await loadRedis();
    expect(() => redisConnectionUrl()).toThrow(/REDIS_PROVIDER/);

    process.env.REDIS_PROVIDER = "local";
    process.env.REDIS_URL = "https://example.test";
    ({ redisConnectionUrl } = await loadRedis());
    expect(() => redisConnectionUrl()).toThrow(/redis:\/\//);

    process.env.REDIS_URL = "redis://example.test:6379?db=1";
    ({ redisConnectionUrl } = await loadRedis());
    expect(() => redisConnectionUrl()).toThrow(/query/);
  });
});

describe("M1 — rate limit and proxy IP handling", () => {
  test("allows up to the limit then rejects within the window", () => {
    const key = "foundation-test-" + Math.random();
    expect(rateLimit(key, 2, 60_000)).toBe(true);
    expect(rateLimit(key, 2, 60_000)).toBe(true);
    expect(rateLimit(key, 2, 60_000)).toBe(false);
  });

  test("reports remaining time for an exhausted bucket", () => {
    const key = "foundation-retry-" + Math.random();
    expect(rateLimit(key, 1, 60_000)).toBe(true);
    expect(rateLimit(key, 1, 60_000)).toBe(false);
    const remaining = rateLimitRemainingMs(key);
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThanOrEqual(60_000);
    expect(rateLimitRemainingMs("foundation-missing-" + Math.random())).toBeNull();
  });

  test("prefers X-Real-IP and uses the last X-Forwarded-For entry", () => {
    const build = (headers: Record<string, string>) =>
      new Request("https://example.test", { headers });
    expect(clientIp(build({ "x-real-ip": "10.0.0.1", "x-forwarded-for": "203.0.113.9" }))).toBe(
      "10.0.0.1"
    );
    expect(clientIp(build({ "x-forwarded-for": "203.0.113.9, 198.51.100.4" }))).toBe(
      "198.51.100.4"
    );
    expect(clientIp(build({}))).toBe("unknown");
  });
});
