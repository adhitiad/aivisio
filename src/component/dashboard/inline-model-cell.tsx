"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Check, Loader2, Pencil } from "lucide-react";
import { Button } from "@/component/ui/button";
import { Input } from "@/component/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/component/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";

const CUSTOM = "__custom__";

/** Edit model provider LANGSUNG di baris tabel: pilih daftar atau ketik manual. */
export function InlineModelCell({
  providerKey,
  model,
  availableModels,
}: {
  providerKey: string;
  model: string;
  availableModels: string[];
}) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [value, setValue] = useState(model);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setValue(model);
    setDirty(false);
    setEditing(false);
  }, [model, providerKey]);

  const options = [...new Set([...availableModels, model].filter(Boolean))];
  const choice = options.includes(value) ? value : CUSTOM;

  async function save() {
    if (!dirty || !value.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/ai-providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: providerKey, model: value.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? t("common.retry"));
      toast({ title: t("providers.savedToast") });
      setDirty(false);
      setEditing(false);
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

  if (!editing) {
    return (
      <Button
        variant="ghost"
        className="h-auto max-w-[280px] justify-start p-0 font-mono text-xs text-muted-foreground"
        onClick={() => setEditing(true)}
        aria-label={`${t("providers.model")} ${providerKey}`}
      >
        <span className="truncate">{model || "N/A"}</span>
        <Pencil className="ml-1 h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      {options.length > 0 ? (
        <Select
          value={choice}
          onValueChange={(v) => {
            setValue(v === CUSTOM ? "" : v);
            setDirty(true);
          }}
        >
          <SelectTrigger
            className="h-8 w-[190px] font-mono text-xs"
            aria-label={t("providers.model")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM}>{t("providers.otherModel")}</SelectItem>
          </SelectContent>
        </Select>
      ) : null}
      {choice === CUSTOM || options.length === 0 ? (
        <Input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setDirty(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
          }}
          className="h-8 w-[190px] font-mono text-xs"
          aria-label={t("providers.model")}
        />
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 shrink-0"
        onClick={() => void save()}
        disabled={saving || !dirty}
        aria-label={t("common.save")}
      >
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Check className="h-4 w-4" aria-hidden="true" />
        )}
      </Button>
    </div>
  );
}
