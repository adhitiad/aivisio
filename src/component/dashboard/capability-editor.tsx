"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Loader2, Save } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Button } from "@/component/ui/button";
import { Input } from "@/component/ui/input";
import { Label } from "@/component/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/component/ui/select";
import { Switch } from "@/component/ui/switch";
import { useToast } from "@/hooks/use-toast";

export type CapabilityRow = {
  capability: string;
  providerKey: string;
  model: string;
  tool: string;
  baseUrl: string;
  apiKeyMask: string;
  note: string | null;
  enabled: boolean;
  configured: boolean;
};

export type CapabilityProvider = {
  key: string;
  label: string;
  models: string[];
  hasKey: boolean;
};

const LABELS: Record<string, string> = {
  chat: "Teks / Chat",
  vision: "Vision / Gambar",
  image: "Image generation",
  video: "Video generation",
  tts: "Text-to-speech",
  research: "Riset web",
};

const CUSTOM = "__custom__";
const MANUAL = "__manual__";
const NONE = "__none__";

/**
 * Pilih provider yang sudah punya API key, lalu pilih model dari daftar
 * provider itu (atau ketik "model lainnya"). Semua di protected.
 */
export function CapabilityEditor({
  row,
  providers,
}: {
  row: CapabilityRow;
  providers: CapabilityProvider[];
}) {
  const t = useT();
  const tCommon = useT("common");
  const router = useRouter();
  const { toast } = useToast();

  // Hanya provider yang sudah punya key yang bisa dipilih.
  const withKey = providers.filter((p) => p.hasKey);
  const manual = formProviderIsManual(row.providerKey);

  const [form, setForm] = useState({
    providerKey: row.providerKey || (withKey[0]?.key ?? NONE),
    model: row.model,
    tool: row.tool,
    baseUrl: row.baseUrl,
    apiKey: "",
    enabled: row.enabled,
  });
  const [modelChoice, setModelChoice] = useState(() =>
    providerHasModel(row.providerKey, row.model, providers) ? row.model : CUSTOM
  );
  const [customModel, setCustomModel] = useState(() =>
    row.model && !providerHasModel(row.providerKey, row.model, providers) ? row.model : ""
  );
  const [dirtyKey, setDirtyKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelError, setModelError] = useState("");

  useEffect(() => {
    setForm({
      providerKey: row.providerKey || (withKey[0]?.key ?? NONE),
      model: row.model,
      tool: row.tool,
      baseUrl: row.baseUrl,
      apiKey: "",
      enabled: row.enabled,
    });
    setModelChoice(providerHasModel(row.providerKey, row.model, providers) ? row.model : CUSTOM);
    setCustomModel(
      row.model && !providerHasModel(row.providerKey, row.model, providers) ? row.model : ""
    );
    setDirtyKey(false);
  }, [row.capability, row.providerKey, row.model, row.tool, row.baseUrl, row.enabled]);

  const isManual = form.providerKey === MANUAL || form.providerKey === NONE;
  const selectedProvider = withKey.find((p) => p.key === form.providerKey);
  const modelList = [
    ...new Set([
      ...(fetchedModels.length ? fetchedModels : []),
      ...(selectedProvider?.models ?? []),
    ]),
  ];

  // Ambil daftar model langsung dari provider saat provider dipilih.
  useEffect(() => {
    if (isManual || !form.providerKey) {
      setFetchedModels([]);
      setModelError("");
      return;
    }
    let cancelled = false;
    setLoadingModels(true);
    setModelError("");
    fetch(`/api/ai-providers/models?key=${encodeURIComponent(form.providerKey)}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data: { models?: string[]; error?: string }) => {
        if (cancelled) return;
        if (Array.isArray(data.models) && data.models.length > 0) {
          setFetchedModels(data.models);
        } else if (data.error) {
          setModelError(data.error);
        }
      })
      .catch(() => {
        if (!cancelled) setModelError(t("providers.modelFetchFailed"));
      })
      .finally(() => {
        if (!cancelled) setLoadingModels(false);
      });
    return () => {
      cancelled = true;
    };
  }, [form.providerKey, isManual, t]);

  async function save() {
    setSaving(true);
    try {
      const finalModel = modelChoice === CUSTOM ? customModel.trim() : form.model.trim();
      const payload: Record<string, unknown> = {
        capability: row.capability,
        providerKey: isManual ? "" : form.providerKey,
        model: finalModel,
        tool: isManual ? form.tool.trim() : (selectedProvider?.key ?? form.tool.trim()),
        baseUrl: isManual ? form.baseUrl.trim() : "",
        enabled: form.enabled,
      };
      if (isManual && dirtyKey && form.apiKey.trim()) payload.apiKey = form.apiKey.trim();
      const res = await fetch("/api/ai-capabilities", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? t("common.retry"));
      toast({ title: t("providers.savedToast") });
      router.invalidate();
    } catch (err) {
      toast({
        title: t("providers.saveFailed"),
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="grid gap-4 bg-card p-5" aria-label={`Capability ${row.capability}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{LABELS[row.capability] ?? row.capability}</h2>
          <p className="text-xs text-muted-foreground">
            {row.configured ? t("providers.configured") : t("providers.notConfigured")}
            {row.note ? ` · ${row.note}` : ""}
          </p>
        </div>
        <Button onClick={() => void save()} disabled={saving} className="h-9">
          {saving ? (
            <Loader2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          {tCommon("save")}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`cap-provider-${row.capability}`}>{t("providers.provider")}</Label>
          <Select
            value={form.providerKey}
            onValueChange={(v) => {
              const nextProvider = withKey.find((p) => p.key === v);
              const firstModel = nextProvider?.models[0] ?? "";
              setForm({
                ...form,
                providerKey: v,
                model: v === MANUAL || v === NONE ? "" : firstModel,
              });
              setModelChoice(
                v === MANUAL || v === NONE ? CUSTOM : firstModel ? firstModel : CUSTOM
              );
              setCustomModel("");
            }}
          >
            <SelectTrigger id={`cap-provider-${row.capability}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{t("providers.noProvider")}</SelectItem>
              {withKey.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {p.label}
                </SelectItem>
              ))}
              <SelectItem value={MANUAL}>{t("providers.manualProvider")}</SelectItem>
            </SelectContent>
          </Select>
          {!isManual && !selectedProvider && (
            <p className="text-xs text-muted-foreground">{t("providers.noProviderWithKey")}</p>
          )}
        </div>

        {isManual ? (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor={`cap-tool-${row.capability}`}>{t("providers.toolName")}</Label>
              <Input
                id={`cap-tool-${row.capability}`}
                value={form.tool}
                onChange={(e) => setForm({ ...form, tool: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`cap-model-${row.capability}`}>{t("providers.model")}</Label>
              <Input
                id={`cap-model-${row.capability}`}
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`cap-base-${row.capability}`}>{t("providers.baseUrl")}</Label>
              <Input
                id={`cap-base-${row.capability}`}
                value={form.baseUrl}
                onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor={`cap-key-${row.capability}`}>
                {t("providers.apiKey")} {row.apiKeyMask ? `(${row.apiKeyMask})` : ""}
              </Label>
              <Input
                id={`cap-key-${row.capability}`}
                type="password"
                value={form.apiKey}
                onChange={(e) => {
                  setForm({ ...form, apiKey: e.target.value });
                  setDirtyKey(true);
                }}
              />
            </div>
          </>
        ) : (
          <div className="grid gap-1.5">
            <Label htmlFor={`cap-model-${row.capability}`}>{t("providers.model")}</Label>
            <Select
              value={
                modelChoice === CUSTOM
                  ? CUSTOM
                  : modelList.includes(modelChoice)
                    ? modelChoice
                    : CUSTOM
              }
              onValueChange={(v) => {
                setModelChoice(v);
                if (v !== CUSTOM) {
                  setForm({ ...form, model: v });
                  setCustomModel("");
                } else {
                  setForm({ ...form, model: customModel });
                }
              }}
            >
              <SelectTrigger id={`cap-model-${row.capability}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {loadingModels && (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    {t("providers.loadingModels")}
                  </div>
                )}
                {modelList.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
                <SelectItem value={CUSTOM}>{t("providers.otherModel")}</SelectItem>
              </SelectContent>
            </Select>
            {modelError && (
              <p className="text-xs text-muted-foreground">
                {t("providers.modelFetchFailedHint")}: {modelError}
              </p>
            )}
            {modelChoice === CUSTOM && (
              <Input
                className="mt-2"
                value={customModel}
                placeholder={t("providers.modelPlaceholder")}
                onChange={(e) => {
                  setCustomModel(e.target.value);
                  setForm({ ...form, model: e.target.value });
                }}
              />
            )}
          </div>
        )}

        <div className="flex items-center gap-2 sm:col-span-2">
          <Switch
            id={`cap-enabled-${row.capability}`}
            checked={form.enabled}
            onCheckedChange={(v) => setForm({ ...form, enabled: v })}
          />
          <Label htmlFor={`cap-enabled-${row.capability}`}>{t("providers.enabled")}</Label>
        </div>
      </div>
    </section>
  );
}

function formProviderIsManual(key: string): boolean {
  return key === MANUAL || key === NONE;
}

function providerHasModel(key: string, model: string, providers: CapabilityProvider[]): boolean {
  return providers.find((p) => p.key === key)?.models.includes(model) ?? false;
}
