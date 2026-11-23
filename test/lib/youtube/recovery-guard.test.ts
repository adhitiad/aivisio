import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  createRecoveryAction,
  approveRecoveryAction,
  executeRecoveryAction,
  isAllowedRecoveryAction,
  canRetryUploadSafely,
  isRecoveryKillSwitchEnabled,
  setRecoveryKillSwitch,
} from "@/lib/youtube/recovery-guard";

describe("P3.9.4 — Guarded recovery automation", () => {
  const USER_ID = `recovery-test-user-${randomUUID()}`;

  beforeAll(async () => {
    await db.user.create({
      data: {
        id: USER_ID,
        name: "Recovery Test User",
        email: `${USER_ID}@example.test`,
      },
    });
  });

  afterAll(async () => {
    await db.user.delete({ where: { id: USER_ID } });
  });

  test("only allowed actions are accepted", () => {
    expect(isAllowedRecoveryAction("retry-upload")).toBe(true);
    expect(isAllowedRecoveryAction("cancel-upload")).toBe(true);
    expect(isAllowedRecoveryAction("reset-session")).toBe(true);
    expect(isAllowedRecoveryAction("requeue-publication")).toBe(true);
    expect(isAllowedRecoveryAction("delete-everything")).toBe(false);
    expect(isAllowedRecoveryAction("")).toBe(false);
  });

  test("kill switch is off by default", async () => {
    expect(await isRecoveryKillSwitchEnabled()).toBe(false);
  });

  test("kill switch can be toggled", async () => {
    await setRecoveryKillSwitch(true);
    expect(await isRecoveryKillSwitchEnabled()).toBe(true);
    await setRecoveryKillSwitch(false);
    expect(await isRecoveryKillSwitchEnabled()).toBe(false);
  });

  test("create recovery action defaults to dryRun=true and pending", async () => {
    const action = await createRecoveryAction({
      userId: USER_ID,
      action: "requeue-publication",
      dryRun: true,
      requestedBy: USER_ID,
      payload: { publicationId: "pub-001" },
    });
    expect(action.dryRun).toBe(true);
    expect(action.status).toBe("pending");
    expect(action.action).toBe("requeue-publication");
    expect(action.requestedBy).toBe(USER_ID);
    expect(action.approvedBy).toBe(null);
  });
  test("non-dry-run execution without approval is rejected", async () => {
    const action = await createRecoveryAction({
      userId: USER_ID,
      action: "cancel-upload",
      dryRun: false,
      requestedBy: USER_ID,
      payload: { publicationId: "pub-002" },
    });
    expect(action.status).toBe("pending");

    let threw = false;
    try {
      await executeRecoveryAction(action.id, USER_ID);
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });

  test("dry-run execution completes without approval", async () => {
    const action = await createRecoveryAction({
      userId: USER_ID,
      action: "requeue-publication",
      dryRun: true,
      requestedBy: USER_ID,
      payload: { publicationId: "pub-003" },
    });

    const result = await executeRecoveryAction(action.id, USER_ID);
    expect(result.status).toBe("completed");
    expect(result.dryRun).toBe(true);
    expect(result.executedAt === null).toBe(false);
  });

  test("approved non-dry-run execution completes", async () => {
    const action = await createRecoveryAction({
      userId: USER_ID,
      action: "requeue-publication",
      dryRun: false,
      requestedBy: USER_ID,
      payload: { publicationId: "pub-004" },
    });

    await approveRecoveryAction(action.id, USER_ID, "operator-001");
    const result = await executeRecoveryAction(action.id, USER_ID);
    expect(result.status).toBe("completed");
    expect(result.approvedBy).toBe("operator-001");
  });

  test("kill switch blocks non-dry-run execution", async () => {
    await setRecoveryKillSwitch(true);
    try {
      const action = await createRecoveryAction({
        userId: USER_ID,
        action: "cancel-upload",
        dryRun: false,
        requestedBy: USER_ID,
        payload: { publicationId: "pub-005" },
      });
      await approveRecoveryAction(action.id, USER_ID, "operator-001");
      let threw = false;
      try {
        await executeRecoveryAction(action.id, USER_ID);
      } catch {
        threw = true;
      }
      expect(threw).toBe(true);
    } finally {
      await setRecoveryKillSwitch(false);
    }
  });

  test("canRetryUploadSafely returns false for nonexistent publication", async () => {
    expect(await canRetryUploadSafely("nonexistent-pub", USER_ID)).toBe(false);
  });
});
