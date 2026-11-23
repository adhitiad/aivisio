import { expect, test } from "@playwright/test";

test("/api/health returns a health payload", async ({ request }) => {
  const response = await request.get("/api/health");
  const body = await response.json();

  expect([200, 503]).toContain(response.status());
  expect(body).toHaveProperty("status");
  expect(["ok", "degraded"]).toContain(body.status);
});
