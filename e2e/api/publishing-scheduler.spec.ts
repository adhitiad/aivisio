import { expect, test } from "@playwright/test";
import { E2E_CRON_SECRET } from "../fixtures/config";

const SCHEDULER = "/api/youtube/publish/scheduler";

test.describe("Publishing scheduler API contract (OPS-01)", () => {
  test("GET rejects a request without the cron secret", async ({ request }) => {
    const response = await request.get(SCHEDULER);
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({
      error: "Unauthorized scheduler request.",
    });
  });

  test("GET rejects a too-short cron secret", async ({ request }) => {
    const response = await request.get(SCHEDULER, {
      headers: { Authorization: "Bearer too-short" },
    });
    expect(response.status()).toBe(401);
  });

  test("GET with valid secret returns the observability payload", async ({ request }) => {
    const response = await request.get(SCHEDULER, {
      headers: { Authorization: `Bearer ${E2E_CRON_SECRET}` },
    });

    expect([200, 503]).toContain(response.status());
    const body = await response.json();
    expect(body).toHaveProperty("observedAt");
    expect(body).toHaveProperty("thresholds");
    expect(body).toHaveProperty("queue");
    expect(body).toHaveProperty("worker");
    expect(body.status).toMatch(/^(ok|running|degraded|unknown)$/);
  });

  test("health endpoint reports a payload without a secret", async ({ request }) => {
    const response = await request.get("/api/health");
    const body = await response.json();
    expect([200, 503]).toContain(response.status());
    expect(body).toHaveProperty("status");
    expect(body).toHaveProperty("db");
    expect(body).toHaveProperty("timestamp");
  });
});
