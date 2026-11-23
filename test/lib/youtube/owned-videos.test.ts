import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db";
import { syncOwnedVideos, YoutubeIntegrationError } from "@/lib/youtube/oauth";

describe("M2 — creator-owned YouTube video catalog sync", () => {
  const userId = `owned-video-owner-${randomUUID()}`;
  const otherUserId = `owned-video-other-${randomUUID()}`;
  const externalChannelId = `owned-video-channel-${randomUUID()}`;

  beforeAll(async () => {
    await db.user.createMany({
      data: [
        { id: userId, name: "Video Owner", email: `${userId}@example.test` },
        {
          id: otherUserId,
          name: "Video Other",
          email: `${otherUserId}@example.test`,
        },
      ],
    });
    await db.youtubeChannel.create({
      data: {
        userId,
        youtubeChannelId: externalChannelId,
        title: "Owned Channel",
      },
    });
  });

  afterAll(async () => {
    await db.youtubeOwnedVideo.deleteMany({
      where: { userId: { in: [userId, otherUserId] } },
    });
    await db.youtubeChannel.deleteMany({ where: { userId } });
    await db.user.deleteMany({ where: { id: { in: [userId, otherUserId] } } });
  });

  function video(overrides: Record<string, unknown> = {}) {
    return {
      id: "yt-video-" + randomUUID(),
      snippet: {
        title: "Video Satu",
        description: "Deskripsi",
        channelId: externalChannelId,
        publishedAt: "2026-01-02T03:04:05.000Z",
        thumbnails: { high: { url: "https://i.ytimg.com/vi/x/hqdefault.jpg" } },
      },
      statistics: { viewCount: "1234", likeCount: "56", commentCount: "7" },
      contentDetails: { duration: "PT1H2M3S" },
      status: { privacyStatus: "public" },
      ...overrides,
    };
  }

  test("stores public statistics and provenance for the owner channel only", async () => {
    const item = video();
    expect(await syncOwnedVideos(userId, [item])).toBe(1);

    const stored = await db.youtubeOwnedVideo.findUniqueOrThrow({
      where: { youtubeVideoId: item.id },
    });
    const channel = await db.youtubeChannel.findUniqueOrThrow({
      where: { youtubeChannelId: externalChannelId },
    });

    expect(stored.userId).toBe(userId);
    expect(stored.channelId).toBe(channel.id);
    expect(stored.viewCount).toBe(1234n);
    expect(stored.likeCount).toBe(56n);
    expect(stored.durationSeconds).toBe(3723);
    expect(stored.privacyStatus).toBe("public");
    expect(stored.source).toBe("youtube-data-api-v3");
  });

  test("upserts on refresh instead of duplicating the video", async () => {
    const item = video({
      statistics: { viewCount: "2000", likeCount: "60", commentCount: "9" },
    });
    await syncOwnedVideos(userId, [item]);

    const rows = await db.youtubeOwnedVideo.findMany({
      where: { youtubeVideoId: item.id },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.viewCount).toBe(2000n);
  });

  test("skips videos from channels the user does not own", async () => {
    const item = video({
      snippet: {
        title: "Video Asing",
        channelId: "not-owned-channel",
      },
    });
    expect(await syncOwnedVideos(userId, [item])).toBe(0);
    expect(
      await db.youtubeOwnedVideo.findUnique({
        where: { youtubeVideoId: item.id },
      })
    ).toBeNull();
  });

  test("rejects a video already linked to another user", async () => {
    const item = video();
    await db.youtubeOwnedVideo.create({
      data: {
        userId: otherUserId,
        youtubeVideoId: item.id,
        channelId: (await db.youtubeChannel.findFirstOrThrow({ where: { userId } })).id,
        title: "Video Milik User Lain",
      },
    });

    await expect(syncOwnedVideos(userId, [item])).rejects.toMatchObject({
      code: "YOUTUBE_VIDEO_ALREADY_LINKED",
      status: 409,
    } satisfies Partial<YoutubeIntegrationError>);
  });
});
