"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Check, KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/component/ui/button";
import { Input } from "@/component/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";

/**
 * Input API key LANGSUNG di baris tabel. Kosong = key tersimpan (mask),
 * ketik key baru = ganti, klik X = hapus. Auto-save saat Enter / blur.
 */
export function InlineKeyCell({
  providerKey,
  keyMask,
  hasKey,
}: {
  providerKey: string;
  keyMask: string;
  hasKey: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [value, setValue] = useState("");
  const [dirty, setDirty] = useState(false);
  const [clear, setClear] = useState(false);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setValue("");
    setDirty(false);
    setClear(false);
  }, [providerKey, keyMask]);

  async function save(clearKey = false) {
    if (!dirty && !clearKey) return;
    setSaving(true);
    try {
      const res = await fetch("/api/ai-providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: providerKey, apiKey: clearKey ? "" : value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? t("common.retry"));
      toast({ title: clearKey ? t("providers.keyCleared") : t("providers.savedToast") });
      setValue("");
      setDirty(false);
      setClear(false);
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
    <form
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty && value.trim()) void save();
      }}
    >
      <div className="relative flex-1">
        <Input
          ref={inputRef}
          type="password"
          name="apiKey"
          autoComplete="off"
          aria-label={`API Key ${providerKey}`}
          placeholder={hasKey ? keyMask || "••••••" : t("providers.noKey")}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setDirty(true);
            setClear(false);
          }}
          onBlur={() => {
            if (dirty && value.trim()) void save();
          }}
          className="h-8 pr-8 text-xs font-mono"
        />
        {saving && (
          <Loader2
            className="absolute right-2 top-2 h-4 w-4 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        )}
      </div>
      {dirty && value.trim() && !saving && (
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          aria-label={t("common.save")}
          title={t("common.save")}
        >
          <Check className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
      {hasKey && !dirty && !saving && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 text-muted-foreground"
          onClick={() => {
            setClear(true);
            void save(true);
          }}
          aria-label={t("providers.clearKey")}
          title={t("providers.clearKey")}
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
    </form>
  );
}
