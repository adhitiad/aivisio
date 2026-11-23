import { db } from "@/lib/db";
import { moduleLogger } from "@/lib/logger";

const log = moduleLogger("youtube-publishing-reconciliation");

export const STALE_RUN_THRESHOLD_MS = 15 * 60_000;

export async function reconcileStaleWorkerRuns(
  now: Date = new Date(),
  thresholdMs: number = STALE_RUN_THRESHOLD_MS
): Promise<number> {
  const staleBefore = new Date(now.getTime() - thresholdMs);
  const result = await db.youtubeWorkerRun.updateMany({
    where: { status: "running", startedAt: { lt: staleBefore } },
    data: {
      status: "interrupted",
      completedAt: now,
      error: "Run exceeded stale threshold without completion",
    },
  });
  if (result.count > 0)
    log.warn({ count: result.count, thresholdMs }, "Reconciled stale YouTube worker runs");
  return result.count;
}
