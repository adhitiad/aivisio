import "./env";

import { randomUUID } from "node:crypto";
import { expect, test as base } from "@playwright/test";
import { makeSignature } from "better-auth/crypto";
import { db } from "../../src/lib/db";
import { E2E_BASE_URL } from "./config";

export type SignedInUser = { userId: string; email: string };

export const test = base.extend<{ signedInUser: SignedInUser }>({
  signedInUser: async ({ context }, use) => {
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!secret) throw new Error("BETTER_AUTH_SECRET wajib tersedia untuk E2E.");

    const suffix = randomUUID().slice(0, 12);
    const userId = `e2e-intelligence-${suffix}`;
    const email = `${userId}@example.test`;
    const token = randomUUID();

    await db.user.create({
      data: { id: userId, name: "E2E Intelligence Owner", email },
    });
    await db.session.create({
      data: { token, userId, expiresAt: new Date(Date.now() + 60 * 60_000) },
    });

    const signature = await makeSignature(token, secret);
    await context.addCookies([
      {
        name: "better-auth.session_token",
        value: `${token}.${signature}`,
        url: E2E_BASE_URL,
      },
      { name: "NEXT_LOCALE", value: "id", url: E2E_BASE_URL },
    ]);

    const user: SignedInUser = { userId, email };
    try {
      await use(user);
    } finally {
      await db.youtubeRevenueStream.deleteMany({ where: { userId } });
      await db.session.deleteMany({ where: { userId } });
      await db.user.delete({ where: { id: userId } });
    }
  },
});

export { expect };
