import { db } from "@/lib/db";
import { moduleLogger } from "@/lib/logger";

const log = moduleLogger("retention-cleanup");

// P3.9 retention (DEC-01 locked, 2026-11-20): 60 days for execution history and delivery ledger
const RETENTION_DAYS = 60;

export async function runRetentionCleanup(retentionDays: number = RETENTION_DAYS): Promise<{
  workerRunsDeleted: number;
  deliveriesDeleted: number;
}> {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  // Delete old worker runs (keep recent history)
  const workerRunsResult = await db.youtubeWorkerRun.deleteMany({
    where: {
      status: { in: ["success", "error", "interrupted"] },
      createdAt: { lt: cutoff },
    },
  });

  // Delete old terminal webhook deliveries (keep pending/retrying for processing)
  const deliveriesResult = await db.youtubeWebhookDelivery.deleteMany({
    where: {
      status: { in: ["delivered", "failed", "dead-letter"] },
      createdAt: { lt: cutoff },
    },
  });

  log.info(
    {
      retentionDays,
      cutoff: cutoff.toISOString(),
      workerRunsDeleted: workerRunsResult.count,
      deliveriesDeleted: deliveriesResult.count,
    },
    "Retention cleanup completed"
  );

  return {
    workerRunsDeleted: workerRunsResult.count,
    deliveriesDeleted: deliveriesResult.count,
  };
}

if (process.argv[1]?.endsWith("retention-cleanup.ts")) {
  runRetentionCleanup()
    .then((result) => {
      log.info(result, "Retention cleanup script finished");
      process.exit(0);
    })
    .catch((err) => {
      log.error(
        { err: err instanceof Error ? err.message : "unknown" },
        "Retention cleanup failed"
      );
      process.exit(1);
    });
}
