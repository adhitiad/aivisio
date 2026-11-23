import { randomUUID } from "node:crypto";
import { makeSignature } from "better-auth/crypto";
import { db } from "../../src/lib/db";
import { E2E_BASE_URL } from "../fixtures/config";
import { expect, test } from "../fixtures/session";

async function signInAs(userId: string, role: "OWNER" | "CREATOR" = "CREATOR") {
  const suffix = randomUUID().slice(0, 12);
  const id = `${userId}-${suffix}`;
  const token = randomUUID();
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET wajib tersedia untuk E2E.");
  await db.user.create({
    data: { id, name: "E2E Security User", email: `${id}@example.test`, role },
  });
  await db.session.create({
    data: { token, userId: id, expiresAt: new Date(Date.now() + 60 * 60_000) },
  });
  const signature = await makeSignature(token, secret);
  return {
    id,
    cookies: [
      {
        name: "better-auth.session_token",
        value: `${token}.${signature}`,
        url: E2E_BASE_URL,
      },
    ],
    cleanup: async () => {
      await db.session.deleteMany({ where: { userId: id } });
      await db.user.delete({ where: { id } });
    },
  };
}

test.describe("M0/M1 — foundation & ownership (API)", () => {
  test("CREATOR cannot use the OWNER/ADMIN footage review endpoint", async ({ page }) => {
    const creator = await signInAs("e2e-security-creator");
    try {
      const context = await page.context().browser()!.newContext();
      await context.addCookies(creator.cookies);
      const response = await context.request.patch("/api/studio?resource=footage", {
        data: {
          id: randomUUID(),
          reviewStatus: "approved",
        },
      });
      expect(response.status()).toBe(403);
      await context.close();
    } finally {
      await creator.cleanup();
    }
  });

  test("another owner cannot see a revenue stream recorded by the first owner", async ({
    page,
    signedInUser,
  }) => {
    const stream = await db.youtubeRevenueStream.create({
      data: {
        userId: signedInUser.userId,
        kind: "affiliate",
        name: "Private affiliate entry",
        occurredAt: new Date(),
      },
    });
    const other = await signInAs("e2e-security-other");
    try {
      const context = await page.context().browser()!.newContext();
      await context.addCookies(other.cookies);
      const response = await context.request.get("/api/youtube/revenue-streams");
      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.streams).toBeInstanceOf(Array);
      expect(body.streams.some((item: { id: string }) => item.id === stream.id)).toBe(false);
      await context.close();
    } finally {
      await db.youtubeRevenueStream.delete({ where: { id: stream.id } });
      await other.cleanup();
    }
  });

  test("another owner cannot read a video project belonging to the first owner", async ({
    page,
    signedInUser,
  }) => {
    const project = await db.videoProject.create({
      data: {
        userId: signedInUser.userId,
        topic: "Private video project for ownership test",
        format: "short",
        style: "cinematic",
        renderMode: "fast",
        voice: "off",
      },
    });
    const other = await signInAs("e2e-security-other");
    try {
      const context = await page.context().browser()!.newContext();
      await context.addCookies(other.cookies);
      const response = await context.request.get(`/api/video?id=${project.id}`);
      expect(response.status()).toBe(404);
      await context.close();
    } finally {
      await db.videoProject.delete({ where: { id: project.id } });
      await other.cleanup();
    }
  });

  test("cross-origin mutation is rejected by same-origin guard", async ({ page }) => {
    const response = await page.request.delete("/api/history?id=" + randomUUID(), {
      headers: { Origin: "https://attacker.example" },
    });
    expect([403]).toContain(response.status());
  });
});
