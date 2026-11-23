import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import {
  reconcileStaleWorkerRuns,
  STALE_RUN_THRESHOLD_MS,
} from "@/lib/youtube/publishing-reconciliation";

const NOW = new Date("2026-01-15T10:00:00Z");
const STALE_BEFORE = new Date(NOW.getTime() - STALE_RUN_THRESHOLD_MS - 1000);
const PREFIX = `reconcile-test-${randomUUID()}-`;
let createdRunIds: string[] = [];

function runId(name: string): string {
  const id = `${PREFIX}${name}`;
  createdRunIds.push(id);
  return id;
}

afterEach(async () => {
  if (createdRunIds.length) {
    await db.youtubeWorkerRun.deleteMany({
      where: { runId: { in: createdRunIds } },
    });
    createdRunIds = [];
  }
});

describe("P3.9.1 — Execution reconciliation", () => {
  test("marks stale running runs as interrupted without touching active runs", async () => {
    const staleId = runId("stale");
    const activeId = runId("active");
    const finishedId = runId("finished");

    await db.youtubeWorkerRun.create({
      data: { runId: staleId, status: "running", startedAt: STALE_BEFORE },
    });
    await db.youtubeWorkerRun.create({
      data: { runId: activeId, status: "running", startedAt: NOW },
    });
    await db.youtubeWorkerRun.create({
      data: {
        runId: finishedId,
        status: "success",
        startedAt: STALE_BEFORE,
        completedAt: NOW,
      },
    });

    const count = await reconcileStaleWorkerRuns(NOW);
    expect(count).toBe(1);

    const stale = await db.youtubeWorkerRun.findUnique({
      where: { runId: staleId },
    });
    expect(stale?.status).toBe("interrupted");
    expect(stale?.error).toContain("stale threshold");

    const active = await db.youtubeWorkerRun.findUnique({
      where: { runId: activeId },
    });
    expect(active?.status).toBe("running");

    const finished = await db.youtubeWorkerRun.findUnique({
      where: { runId: finishedId },
    });
    expect(finished?.status).toBe("success");
  });

  test("process crash: run left running after process death is reconciled", async () => {
    const id = runId("crashed");
    await db.youtubeWorkerRun.create({
      data: { runId: id, status: "running", startedAt: STALE_BEFORE },
    });

    const count = await reconcileStaleWorkerRuns(NOW);
    expect(count).toBe(1);

    const run = await db.youtubeWorkerRun.findUnique({ where: { runId: id } });
    expect(run?.status).toBe("interrupted");
    expect(run?.completedAt === null).toBe(false);
  });

  test("overlapping scheduler: concurrent reconciliations are idempotent", async () => {
    const id = runId("overlap");
    await db.youtubeWorkerRun.create({
      data: { runId: id, status: "running", startedAt: STALE_BEFORE },
    });

    const [first, second] = await Promise.all([
      reconcileStaleWorkerRuns(NOW),
      reconcileStaleWorkerRuns(NOW),
    ]);

    expect(first).toBe(1);
    expect(second).toBe(0);

    const run = await db.youtubeWorkerRun.findUnique({ where: { runId: id } });
    expect(run?.status).toBe("interrupted");
  });

  test("clock boundary: run started exactly at threshold is NOT stale", async () => {
    const id = runId("boundary");
    const exactlyAtThreshold = new Date(NOW.getTime() - STALE_RUN_THRESHOLD_MS);
    await db.youtubeWorkerRun.create({
      data: { runId: id, status: "running", startedAt: exactlyAtThreshold },
    });

    const count = await reconcileStaleWorkerRuns(NOW);
    expect(count).toBe(0);

    const run = await db.youtubeWorkerRun.findUnique({ where: { runId: id } });
    expect(run?.status).toBe("running");
  });

  test("returns 0 when no stale runs exist", async () => {
    const count = await reconcileStaleWorkerRuns(NOW);
    expect(count).toBe(0);
  });
});
