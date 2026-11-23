import { db } from "@/lib/db";
import { moduleLogger } from "@/lib/logger";
import { enqueueWebhookDelivery } from "./webhook-delivery";

const log = moduleLogger("youtube-publishing-escalation");

// Escalation window in milliseconds: escalate after 1 hour of unacknowledged critical alert
const ESCALATION_WINDOW_MS = 60 * 60 * 1000;
// Max escalation level before alert stays at top level
const MAX_ESCALATION_LEVEL = 3;

export type EscalationPolicy = {
  escalationWindowMs: number;
  maxEscalationLevel: number;
  inAppOnly: boolean;
};

export const DEFAULT_ESCALATION_POLICY: EscalationPolicy = {
  escalationWindowMs: ESCALATION_WINDOW_MS,
  maxEscalationLevel: MAX_ESCALATION_LEVEL,
  inAppOnly: true, // no email/SMS/push; webhook events are still enqueued (DEC-01)
};

/**
 * Acknowledge an alert. Records who acknowledged and when.
 */
export async function acknowledgeAlert(
  alertId: string,
  userId: string,
  acknowledgedBy: string
): Promise<void> {
  const result = await db.youtubePublishingAlert.updateMany({
    where: { id: alertId, userId, status: "active" },
    data: { acknowledgedBy, acknowledgedAt: new Date() },
  });
  if (result.count === 0) {
    throw new Error("Alert not found, not owned by user, or not active");
  }
  log.info({ alertId, userId, acknowledgedBy }, "Alert acknowledged");
}

/**
 * Snooze an active alert until a given time.
 */
export async function snoozeAlert(alertId: string, userId: string, until: Date): Promise<void> {
  const result = await db.youtubePublishingAlert.updateMany({
    where: { id: alertId, userId, status: "active" },
    data: { snoozedUntil: until },
  });
  if (result.count === 0) {
    throw new Error("Alert not found, not owned by user, or not active");
  }
  log.info({ alertId, userId, until: until.toISOString() }, "Alert snoozed");
}

/**
 * Resolve an active alert.
 */
export async function resolveAlert(alertId: string, userId: string): Promise<void> {
  const result = await db.youtubePublishingAlert.updateMany({
    where: { id: alertId, userId },
    data: { status: "resolved", resolvedAt: new Date() },
  });
  if (result.count === 0) {
    throw new Error("Alert not found or not owned by user");
  }
  log.info({ alertId, userId }, "Alert resolved");
}

/**
 * Reopen a resolved alert (new activation). Resets acknowledgment and escalation.
 */
export async function reopenAlert(
  alertId: string,
  userId: string,
  severity: string,
  title: string,
  detail: string
): Promise<void> {
  const result = await db.youtubePublishingAlert.updateMany({
    where: { id: alertId, userId },
    data: {
      status: "active",
      severity,
      title,
      detail,
      acknowledgedBy: null,
      acknowledgedAt: null,
      snoozedUntil: null,
      escalatedAt: null,
      escalationLevel: 0,
      resolvedAt: null,
      lastSeenAt: new Date(),
    },
  });
  if (result.count === 0) {
    throw new Error("Alert not found or not owned by user");
  }
  log.info({ alertId, userId, severity }, "Alert reopened");
}

/**
 * Escalate overdue active alerts: increment escalationLevel, set escalatedAt,
 * and enqueue webhook delivery for notification.
 * Runs as part of scheduler tick or on-demand.
 */
export async function escalateOverdueAlerts(
  policy: EscalationPolicy = DEFAULT_ESCALATION_POLICY,
  now: Date = new Date()
): Promise<{ escalated: number }> {
  const windowStart = new Date(now.getTime() - policy.escalationWindowMs);

  const overdue = await db.youtubePublishingAlert.findMany({
    where: {
      status: "active",
      acknowledgedAt: null,
      escalationLevel: { lt: policy.maxEscalationLevel },
      AND: [
        {
          OR: [{ snoozedUntil: null }, { snoozedUntil: { lt: now } }],
        },
        {
          OR: [{ escalatedAt: null }, { escalatedAt: { lt: windowStart } }],
        },
      ],
    },
    orderBy: { lastSeenAt: "asc" },
    take: 100,
  });

  let escalated = 0;
  for (const alert of overdue) {
    const nextLevel = (alert.escalationLevel ?? 0) + 1;
    await db.youtubePublishingAlert.update({
      where: { id: alert.id },
      data: {
        escalationLevel: nextLevel,
        escalatedAt: now,
      },
    });

    // DEC-02: webhook adalah satu-satunya kanal notifikasi untuk eskalasi.
    await enqueueWebhookDelivery({
      eventName: "youtube.publishing.alert.escalated",
      payload: {
        alertId: alert.id,
        userId: alert.userId,
        severity: alert.severity,
        title: alert.title,
        detail: alert.detail,
        escalationLevel: nextLevel,
        escalatedAt: now.toISOString(),
      },
      userId: alert.userId,
      idempotencyKey: `alert-escalation:${alert.id}:${nextLevel}`,
    }).catch((err) => {
      log.error(
        {
          alertId: alert.id,
          error: err instanceof Error ? err.message : "unknown",
        },
        "Failed to enqueue escalation webhook"
      );
    });

    escalated++;
    log.info(
      { alertId: alert.id, userId: alert.userId, escalationLevel: nextLevel },
      "Alert escalated"
    );
  }

  return { escalated };
}

/**
 * Get escalation policy summary for dashboard.
 */
export function getEscalationPolicySummary(): EscalationPolicy {
  return { ...DEFAULT_ESCALATION_POLICY };
}
