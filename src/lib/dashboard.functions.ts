import { createServerFn } from "@tanstack/react-start";
import { db } from "./db";
import { getSettings } from "./settings";
import { requirePrincipal } from "./authorization";
import { maskProviderApiKey } from "./provider-secrets";

async function requireUserId(): Promise<string> {
  const principal = await requirePrincipal();
  return principal.userId;
}

async function requireAdmin(): Promise<void> {
  await requirePrincipal(["OWNER", "ADMIN"]);
}

export const getDashboardStatsFn = createServerFn({ method: "GET" }).handler(async () => {
  const principal = await requirePrincipal();
  const isAdmin = principal.role === "OWNER" || principal.role === "ADMIN";
  const userScope = isAdmin ? {} : { userId: principal.userId };
  const [generations, videos, activeProviders, newMessages, recent] = await Promise.all([
    db.generation.count({ where: userScope }),
    db.videoProject.count({ where: userScope }),
    isAdmin ? db.aiProvider.count({ where: { active: true } }) : Promise.resolve(0),
    isAdmin ? db.contactMessage.count({ where: { status: "new" } }) : Promise.resolve(0),
    db.generation.findMany({
      where: userScope,
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, toolId: true, title: true, createdAt: true },
    }),
  ]);
  return { generations, videos, activeProviders, newMessages, recent };
});

export const getHistoryRowsFn = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  const items = await db.generation.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      toolId: true,
      title: true,
      inputs: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return items.map((item) => ({
    ...item,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }));
});

export const getVideoRowsFn = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  const items = await db.videoProject.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      topic: true,
      title: true,
      format: true,
      status: true,
      progress: true,
      durationSec: true,
      fileBytes: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return items.map((item) => ({
    ...item,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }));
});

export const getProviderRowsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const rows = await db.aiProvider.findMany({
    orderBy: { sortOrder: "asc" },
  });
  return rows.map((row) => ({
    id: row.id,
    key: row.key,
    label: row.label,
    model: row.model,
    chatModel: row.chatModel,
    visionModel: row.visionModel,
    availableModels: Array.isArray(row.availableModels)
      ? (row.availableModels as unknown[]).filter((m): m is string => typeof m === "string")
      : [],
    baseUrl: row.baseUrl,
    note: row.note,
    enabled: row.enabled,
    active: row.active,
    status: row.status,
    statusMessage: row.statusMessage,
    keyMask: maskProviderApiKey(row.apiKey) ?? "",
    updatedAt: row.updatedAt.toISOString(),
  }));
});

export const getCapabilityRowsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const rows = await db.aiCapability.findMany({ orderBy: { capability: "asc" } });
  const providers = await db.aiProvider.findMany({
    where: { enabled: true },
    select: {
      key: true,
      label: true,
      availableModels: true,
      model: true,
      chatModel: true,
      apiKey: true,
    },
  });
  return {
    capabilities: rows.map((r) => ({
      capability: r.capability,
      providerKey: r.providerKey,
      model: r.model,
      tool: r.tool,
      baseUrl: r.baseUrl,
      apiKeyMask: maskProviderApiKey(r.apiKey) ?? "",
      note: r.note,
      enabled: r.enabled,
      configured: Boolean(r.enabled && r.model && (r.providerKey || (r.baseUrl && r.tool))),
    })),
    providers: providers.map((p) => {
      const listed = Array.isArray(p.availableModels)
        ? (p.availableModels as unknown[]).filter((m): m is string => typeof m === "string")
        : [];
      const models = [...new Set([...listed, p.model, p.chatModel].filter(Boolean))] as string[];
      return { key: p.key, label: p.label, models, hasKey: Boolean(p.apiKey) };
    }),
  };
});

export const getMessageRowsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const items = await db.contactMessage.findMany({
    orderBy: { createdAt: "desc" },
  });
  return items.map((item) => ({
    ...item,
    subject: item.subject ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }));
});

export const getSettingsPageFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return getSettings();
});
