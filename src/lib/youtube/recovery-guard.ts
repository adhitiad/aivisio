import { db } from "@/lib/db";
import { moduleLogger } from "@/lib/logger";
import type { InputJsonValue } from "@prisma/client/runtime/client";

const log = moduleLogger("youtube-recovery-guard");

const RECOVERY_KILL_SWITCH_KEY = "youtube_recovery_kill_switch";

export type RecoveryAction = {
  id: string;
  userId: string;
  action: string;
  status: string;
  dryRun: boolean;
  requestedBy: string | null;
  approvedBy: string | null;
  approvedAt: Date | null;
  executedAt: Date | null;
  error: string | null;
  payload: Json | null;
  createdAt: Date;
  updatedAt: Date;
};

type Json = InputJsonValue;

export type AllowedRecoveryAction =
  "retry-upload" | "cancel-upload" | "reset-session" | "requeue-publication";

const ALLOWED_ACTIONS: readonly AllowedRecoveryAction[] = [
  "retry-upload",
  "cancel-upload",
  "reset-session",
  "requeue-publication",
];

export function isAllowedRecoveryAction(action: string): action is AllowedRecoveryAction {
  return ALLOWED_ACTIONS.includes(action as AllowedRecoveryAction);
}

export async function isRecoveryKillSwitchEnabled(): Promise<boolean> {
  const setting = await db.setting.findUnique({
    where: { key: RECOVERY_KILL_SWITCH_KEY },
    select: { value: true },
  });
  return setting?.value === "true";
}

export async function setRecoveryKillSwitch(enabled: boolean): Promise<void> {
  await db.setting.upsert({
    where: { key: RECOVERY_KILL_SWITCH_KEY },
    create: {
      key: RECOVERY_KILL_SWITCH_KEY,
      value: enabled ? "true" : "false",
    },
    update: { value: enabled ? "true" : "false" },
  });
  log.warn({ enabled }, "Recovery kill switch changed");
}

export async function canRetryUploadSafely(
  publicationId: string,
  userId: string
): Promise<boolean> {
  const pub = await db.youtubePublication.findFirst({
    where: { id: publicationId, userId },
    select: {
      id: true,
      status: true,
      youtubeVideoId: true,
      uploadAttempts: true,
      maxUploadAttempts: true,
      lockedAt: true,
      lockedBy: true,
      nextAttemptAt: true,
    },
  });
  if (!pub) return false;
  if (pub.youtubeVideoId) return false;
  if (pub.uploadAttempts >= pub.maxUploadAttempts) return false;
  if (pub.status === "uploading" && pub.lockedAt && pub.lockedBy) return false;
  return true;
}

export async function createRecoveryAction(input: {
  userId: string;
  action: AllowedRecoveryAction;
  dryRun?: boolean;
  requestedBy?: string;
  payload?: Json;
}): Promise<RecoveryAction> {
  const { userId, action, dryRun = true, requestedBy, payload } = input;

  const record = await db.youtubeRecoveryAction.create({
    data: { userId, action, status: "pending", dryRun, requestedBy, payload },
    select: {
      id: true,
      userId: true,
      action: true,
      status: true,
      dryRun: true,
      requestedBy: true,
      approvedBy: true,
      approvedAt: true,
      executedAt: true,
      error: true,
      payload: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  log.info({ userId, actionId: record.id, action, dryRun }, "Recovery action created");
  return record;
}

export async function approveRecoveryAction(
  actionId: string,
  userId: string,
  approvedBy: string
): Promise<RecoveryAction> {
  const record = await db.youtubeRecoveryAction.findFirst({
    where: { id: actionId, userId },
  });
  if (!record) throw new Error("Recovery action not found or not owned by user");

  const updated = await db.youtubeRecoveryAction.update({
    where: { id: actionId },
    data: { status: "approved", approvedBy, approvedAt: new Date() },
    select: {
      id: true,
      userId: true,
      action: true,
      status: true,
      dryRun: true,
      requestedBy: true,
      approvedBy: true,
      approvedAt: true,
      executedAt: true,
      error: true,
      payload: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  log.info({ userId, actionId, action: record.action, approvedBy }, "Recovery action approved");
  return updated;
}

export async function executeRecoveryAction(
  actionId: string,
  userId: string
): Promise<RecoveryAction> {
  const record = await db.youtubeRecoveryAction.findFirst({
    where: { id: actionId, userId },
  });
  if (!record) throw new Error("Recovery action not found or not owned by user");

  if (record.status !== "pending" && record.status !== "approved") {
    throw new Error("Recovery action already in terminal state");
  }

  if (!record.dryRun && (await isRecoveryKillSwitchEnabled())) {
    throw new Error("Recovery kill switch is enabled; mutations are blocked");
  }

  if (!record.dryRun && record.status !== "approved") {
    throw new Error("Non-dry-run recovery action requires approval before execution");
  }

  if (record.action === "retry-upload") {
    const pubId = (record.payload as unknown as { publicationId?: string })?.publicationId as
      string | undefined;
    if (!pubId) throw new Error("retry-upload requires publicationId in payload");
    const safe = await canRetryUploadSafely(pubId, userId);
    if (!safe)
      throw new Error("Upload retry not safe: session/state reconciliation required first");
  }

  const now = new Date();
  let error: string | null = null;

  try {
    if (!record.dryRun) {
      await performGuardedMutation(record.action, userId, record.payload as Json | null);
    } else {
      log.info(
        { userId, actionId, action: record.action },
        "Dry-run recovery action validated (no mutation)"
      );
    }
  } catch (execError) {
    error = execError instanceof Error ? execError.message.slice(0, 500) : "Execution failed";
    log.error(
      { userId, actionId, action: record.action, error },
      "Recovery action execution failed"
    );
  }

  const updated = await db.youtubeRecoveryAction.update({
    where: { id: actionId },
    data: {
      status: error ? "rejected" : "completed",
      executedAt: now,
      error,
      updatedAt: now,
    },
    select: {
      id: true,
      userId: true,
      action: true,
      status: true,
      dryRun: true,
      requestedBy: true,
      approvedBy: true,
      approvedAt: true,
      executedAt: true,
      error: true,
      payload: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return updated;
}

async function performGuardedMutation(
  action: string,
  userId: string,
  payload: Json | null
): Promise<void> {
  const pubId = (payload as unknown as { publicationId?: string })?.publicationId as
    string | undefined;

  switch (action) {
    case "retry-upload": {
      if (!pubId) throw new Error("retry-upload requires publicationId");
      const safe = await canRetryUploadSafely(pubId, userId);
      if (!safe) throw new Error("Upload retry blocked: not safe after reconciliation");
      await db.youtubePublication.updateMany({
        where: { id: pubId, userId, youtubeVideoId: null },
        data: {
          status: "scheduled",
          nextAttemptAt: new Date(),
          lockedAt: null,
          lockedBy: null,
          lastError: null,
        },
      });
      log.info({ userId, publicationId: pubId }, "Publication requeued for retry");
      break;
    }
    case "cancel-upload": {
      if (!pubId) throw new Error("cancel-upload requires publicationId");
      await db.youtubePublication.updateMany({
        where: { id: pubId, userId, status: "uploading", youtubeVideoId: null },
        data: {
          status: "failed",
          lockedAt: null,
          lockedBy: null,
          lastError: "Upload cancelled by operator via guarded recovery",
        },
      });
      log.info({ userId, publicationId: pubId }, "Upload cancelled");
      break;
    }
    case "reset-session": {
      if (!pubId) throw new Error("reset-session requires publicationId");
      await db.youtubePublication.updateMany({
        where: { id: pubId, userId, youtubeVideoId: null },
        data: {
          uploadSessionUriEncrypted: null,
          uploadOffset: BigInt(0),
          lockedAt: null,
          lockedBy: null,
          lastError: "Resumable session reset by operator",
        },
      });
      log.info({ userId, publicationId: pubId }, "Upload session reset");
      break;
    }
    case "requeue-publication": {
      if (!pubId) throw new Error("requeue-publication requires publicationId");
      await db.youtubePublication.updateMany({
        where: { id: pubId, userId, youtubeVideoId: null },
        data: {
          status: "scheduled",
          nextAttemptAt: new Date(),
          lockedAt: null,
          lockedBy: null,
        },
      });
      log.info({ userId, publicationId: pubId }, "Publication requeued");
      break;
    }
    default:
      throw new Error(`Unknown recovery action: ${action}`);
  }
}

export async function listRecoveryActions(
  userId: string,
  opts: { take?: number; cursor?: string } = {}
): Promise<RecoveryAction[]> {
  return db.youtubeRecoveryAction.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: opts.take ?? 20,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      userId: true,
      action: true,
      status: true,
      dryRun: true,
      requestedBy: true,
      approvedBy: true,
      approvedAt: true,
      executedAt: true,
      error: true,
      payload: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function getRecoveryAction(
  actionId: string,
  userId: string
): Promise<RecoveryAction | null> {
  return db.youtubeRecoveryAction.findFirst({
    where: { id: actionId, userId },
    select: {
      id: true,
      userId: true,
      action: true,
      status: true,
      dryRun: true,
      requestedBy: true,
      approvedBy: true,
      approvedAt: true,
      executedAt: true,
      error: true,
      payload: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}
