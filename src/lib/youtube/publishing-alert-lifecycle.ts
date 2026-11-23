import { db } from "@/lib/db";

export async function acknowledgeYoutubePublishingAlert(
  alertId: string,
  userId: string,
  acknowledgedBy: string
) {
  return db.youtubePublishingAlert.updateMany({
    where: { id: alertId, userId, status: "active" },
    data: { acknowledgedBy, acknowledgedAt: new Date() },
  });
}

export async function snoozeYoutubePublishingAlert(alertId: string, userId: string, until: Date) {
  return db.youtubePublishingAlert.updateMany({
    where: { id: alertId, userId, status: "active" },
    data: { snoozedUntil: until },
  });
}

export async function resolveYoutubePublishingAlert(alertId: string, userId: string) {
  return db.youtubePublishingAlert.updateMany({
    where: { id: alertId, userId },
    data: { status: "resolved", resolvedAt: new Date() },
  });
}
