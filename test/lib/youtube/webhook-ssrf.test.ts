import { describe, expect, test } from "vitest";
import { isSafeWebhookUrl } from "@/lib/youtube/webhook-ssrf";

describe("P3.9.3 — SSRF protection for webhook URLs", () => {
  test("allows public HTTPS URLs", () => {
    expect(isSafeWebhookUrl("https://example.com/webhook")).toBe(true);
    expect(isSafeWebhookUrl("https://hooks.example.com/path")).toBe(true);
    expect(isSafeWebhookUrl("https://example.com:443/webhook")).toBe(true);
  });

  test("rejects HTTP (non-HTTPS)", () => {
    expect(isSafeWebhookUrl("http://example.com/webhook")).toBe(false);
  });

  test("rejects localhost", () => {
    expect(isSafeWebhookUrl("https://localhost/webhook")).toBe(false);
    expect(isSafeWebhookUrl("https://localhost:3000/webhook")).toBe(false);
  });

  test("rejects private IP ranges (RFC1918)", () => {
    expect(isSafeWebhookUrl("https://10.0.0.1/webhook")).toBe(false);
    expect(isSafeWebhookUrl("https://192.168.1.1/webhook")).toBe(false);
    expect(isSafeWebhookUrl("https://172.16.0.1/webhook")).toBe(false);
    expect(isSafeWebhookUrl("https://172.31.255.255/webhook")).toBe(false);
  });

  test("rejects loopback and link-local", () => {
    expect(isSafeWebhookUrl("https://127.0.0.1/webhook")).toBe(false);
    expect(isSafeWebhookUrl("https://169.254.169.254/webhook")).toBe(false);
    expect(isSafeWebhookUrl("https:://::1/webhook")).toBe(false);
  });

  test("rejects invalid URLs", () => {
    expect(isSafeWebhookUrl("not-a-url")).toBe(false);
    expect(isSafeWebhookUrl("")).toBe(false);
    expect(isSafeWebhookUrl("ftp://example.com/webhook")).toBe(false);
  });
});
