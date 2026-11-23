"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Loader2, Save, Zap } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Button } from "@/component/ui/button";
import { Input } from "@/component/ui/input";
import { Label } from "@/component/ui/label";
import { Textarea } from "@/component/ui/textarea";
import { useToast } from "@/hooks/use-toast";

export type ProviderEditorRow = {
  key: string;
  label: string;
  baseUrl: string;
  model: string;
  chatModel: string;
  visionModel: string;
  availableModels: string[];
  note: string | null;
  enabled: boolean;
  active: boolean;
  keyMask: string;
};

/**
 * Editor AI name/id — semua nama & ID model disimpan di DB AiProvider
 * dan dikelola di sini (/dashboard/providers), bukan di kode/publik.
 */
export function ProviderEditor({ row }: { row: ProviderEditorRow }) {
  const t = useT();
  const tCommon = useT("common");
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState({
    baseUrl: row.baseUrl,
    model: row.model,
    chatModel: row.chatModel,
    visionModel: row.visionModel,
    availableModels: row.availableModels.join("\n"),
    apiKey: "",
    enabled: row.enabled,
  });
  const [dirtyKey, setDirtyKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setForm({
      baseUrl: row.baseUrl,
      model: row.model,
      chatModel: row.chatModel,
      visionModel: row.visionModel,
      availableModels: row.availableModels.join("\n"),
      apiKey: "",
      enabled: row.enabled,
    });
    setDirtyKey(false);
  }, [
    row.key,
    row.baseUrl,
    row.model,
    row.chatModel,
    row.visionModel,
    row.availableModels,
    row.enabled,
  ]);

  const models = form.availableModels
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  async function save() {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        key: row.key,
        baseUrl: form.baseUrl.trim(),
        model: form.model.trim(),
        chatModel: form.chatModel.trim(),
        visionModel: form.visionModel.trim(),
        availableModels: models,
        enabled: form.enabled,
      };
      if (dirtyKey && form.apiKey.trim()) payload.apiKey = form.apiKey.trim();
      const res = await fetch("/api/ai-providers", {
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

  async function test() {
    setTesting(true);
    try {
      const res = await fetch("/api/ai-providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: row.key,
          baseUrl: form.baseUrl.trim(),
          model: (form.chatModel || form.model).trim(),
          ...(dirtyKey && form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
        }),
      });
      const data = await res.json();
      toast({
        title: data.ok ? `OK: ${row.label}` : `Gagal: ${row.label}`,
        description: data.ok
          ? `${data.latencyMs} ms · ${data.sample ?? ""}`
          : (data.error ?? data.statusMessage),
        variant: data.ok ? "default" : "destructive",
      });
      router.invalidate();
    } catch {
      toast({ title: t("providers.networkError"), variant: "destructive" });
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="grid gap-4 bg-card p-5" aria-label={`Edit ${row.label}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{row.label}</h2>
          <p className="text-xs text-muted-foreground">{row.note}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void test()} disabled={testing} className="h-9">
            {testing ? (
              <Loader2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Zap className="h-4 w-4" aria-hidden="true" />
            )}
            {t("common.test")}
          </Button>
          <Button onClick={() => void save()} disabled={saving} className="h-9">
            {saving ? (
              <Loader2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            {tCommon("save")}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="provider-base">{t("providers.baseUrl")}</Label>
          <Input
            id="provider-base"
            value={form.baseUrl}
            onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="provider-key">
            {t("providers.apiKey")} {row.keyMask ? `(${row.keyMask})` : ""}
          </Label>
          <div className="flex gap-2">
            <Input
              id="provider-key"
              type="password"
              placeholder={row.keyMask ? "••••••" : ""}
              value={form.apiKey}
              onChange={(e) => {
                setForm({ ...form, apiKey: e.target.value });
                setDirtyKey(true);
              }}
            />
            {row.keyMask && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setForm({ ...form, apiKey: "" });
                  setDirtyKey(true);
                }}
              >
                {t("providers.clearKey")}
              </Button>
            )}
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="provider-model">{t("providers.model")}</Label>
          <Input
            id="provider-model"
            value={form.model}
            onChange={(e) => setForm({ ...form, model: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="provider-chat">{t("providers.chatModel")}</Label>
          <Input
            id="provider-chat"
            value={form.chatModel}
            onChange={(e) => setForm({ ...form, chatModel: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="provider-vision">{t("providers.visionModel")}</Label>
          <Input
            id="provider-vision"
            value={form.visionModel}
            onChange={(e) => setForm({ ...form, visionModel: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="provider-models">{t("providers.availableModels")}</Label>
          <Textarea
            id="provider-models"
            rows={Math.max(3, Math.min(8, models.length + 1))}
            value={form.availableModels}
            onChange={(e) => setForm({ ...form, availableModels: e.target.value })}
          />
        </div>
      </div>
    </section>
  );
}
