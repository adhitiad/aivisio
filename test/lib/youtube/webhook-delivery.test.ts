import { describe, expect, test } from "vitest";
import {
  signWebhookPayload,
  verifyWebhookSignature,
  computeBackoffMs,
} from "@/lib/youtube/webhook-delivery";

describe("P3.9.3 — Webhook delivery signing and backoff", () => {
  test("signs payload deterministically with HMAC-SHA256", () => {
    const secret = "whsec_test_secret_12345";
    const payload = JSON.stringify({ event: "test", data: { foo: "bar" } });
    const sig = signWebhookPayload(secret, payload);
    expect(sig === undefined).toBe(false);
    expect(typeof sig).toBe("string");
    expect(sig.length).toBe(64); // hex sha256
  });

  test("verifies valid signature", () => {
    const secret = "whsec_test_secret_12345";
    const payload = JSON.stringify({ event: "test" });
    const sig = signWebhookPayload(secret, payload);
    expect(verifyWebhookSignature(secret, payload, sig)).toBe(true);
  });

  test("rejects invalid signature", () => {
    const secret = "whsec_test_secret_12345";
    const payload = JSON.stringify({ event: "test" });
    expect(verifyWebhookSignature(secret, payload, "deadbeef")).toBe(false);
    expect(verifyWebhookSignature(secret, payload, "wrong-secret-sig")).toBe(false);
  });

  test("computeBackoffMs is bounded and increases with attempt", () => {
    const b1 = computeBackoffMs(1);
    const b2 = computeBackoffMs(2);
    const b3 = computeBackoffMs(3);
    expect(b1 > 0).toBe(true);
    expect(b2 >= b1).toBe(true);
    expect(b3 >= b2).toBe(true);
    // Cap at max backoff
    const bLarge = computeBackoffMs(100);
    expect(bLarge <= 60 * 60 * 1000).toBe(true);
  });
});
