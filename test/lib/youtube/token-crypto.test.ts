import { afterEach, describe, expect, test, vi } from "vitest";

async function loadCrypto() {
  vi.resetModules();
  return import("@/lib/youtube/token-crypto");
}

const KEY_A = "test-secret-key-that-is-long-enough-32";
const KEY_B = "different-secret-key-that-is-long-32";

const original = process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY;
afterEach(() => {
  if (original === undefined) delete process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY;
  else process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY = original;
});

describe("YouTube OAuth token encryption", () => {
  test("encrypts and decrypts tokens with authenticated encryption", async () => {
    process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY = KEY_A;
    const { decryptYoutubeToken, encryptYoutubeToken, isEncryptedYoutubeToken } =
      await loadCrypto();
    const token = "refresh-token-never-return-this-to-the-browser";
    const encrypted = encryptYoutubeToken(token);

    expect(encrypted).not.toContain(token);
    expect(isEncryptedYoutubeToken(encrypted)).toBe(true);
    expect(decryptYoutubeToken(encrypted)).toBe(token);
  });

  test("rejects tokens encrypted with a different key", async () => {
    process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY = KEY_A;
    const { encryptYoutubeToken } = await loadCrypto();
    const encrypted = encryptYoutubeToken("access-token");

    process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY = KEY_B;
    const { decryptYoutubeToken } = await loadCrypto();
    expect(() => decryptYoutubeToken(encrypted)).toThrow();
  });

  test("rejects unencrypted legacy values", async () => {
    process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY = KEY_A;
    const { decryptYoutubeToken } = await loadCrypto();
    expect(() => decryptYoutubeToken("plain-token")).toThrow(/encrypted/i);
  });
});
