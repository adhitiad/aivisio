"use client";

import { Label } from "@/component/ui/label";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useT } from "@/lib/i18n";
import { Button } from "@/component/ui/button";
import { Input } from "@/component/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/component/ui/select";

type Stream = {
  id: string;
  kind: "affiliate" | "product" | "sponsorship" | "membership";
  name: string;
  status: "recorded" | "pending" | "paid" | "cancelled";
  amount: number | null;
  currencyCode: string;
  occurredAt: string;
  evidenceUrl: string | null;
  consentReference: string | null;
  source: string;
  notes: string | null;
};

const KINDS = ["affiliate", "product", "sponsorship", "membership"] as const;
const STATUSES = ["recorded", "pending", "paid", "cancelled"] as const;
const money = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function YoutubeRevenueStreams() {
  const t = useT("dashboard");
  const label = (key: string) => t("youtubeRevenue.stream." + key);
  const [streams, setStreams] = useState<Stream[]>([]);
  const [kind, setKind] = useState<(typeof KINDS)[number]>("affiliate");
  const [name, setName] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("recorded");
  const [amount, setAmount] = useState("");
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [consentReference, setConsentReference] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/youtube/revenue-streams", {
        cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || label("loadFailed"));
      setStreams((payload.streams ?? []) as Stream[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : label("loadFailed"));
    }
  }, [label]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/youtube/revenue-streams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          name,
          status,
          amount: amount.trim() ? Number(amount) : null,
          occurredAt: new Date(occurredAt + "T00:00:00.000Z").toISOString(),
          evidenceUrl: evidenceUrl.trim() || null,
          consentReference: consentReference.trim() || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || label("saveFailed"));
      setName("");
      setAmount("");
      setEvidenceUrl("");
      setConsentReference("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : label("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl bg-card p-4">
      <div>
        <h2 className="font-semibold">{label("title")}</h2>
        <p className="text-xs leading-relaxed text-muted-foreground">{label("subtitle")}</p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Label className="space-y-1.5 text-sm">
          <span className="font-medium">{label("kind")}</span>
          <Select value={kind} onValueChange={(value) => setKind(value as typeof kind)}>
            <SelectTrigger className="h-10 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KINDS.map((value) => (
                <SelectItem key={value} value={value}>
                  {label("kinds." + value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Label>
        <Label className="space-y-1.5 text-sm">
          <span className="font-medium">{label("name")}</span>
          <Input
            required
            maxLength={200}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3"
          />
        </Label>
        <Label className="space-y-1.5 text-sm">
          <span className="font-medium">{label("status")}</span>
          <Select value={status} onValueChange={(value) => setStatus(value as typeof status)}>
            <SelectTrigger className="h-10 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {label("statuses." + value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Label>
        <Label className="space-y-1.5 text-sm">
          <span className="font-medium">{label("amount")}</span>
          <Input
            type="number"
            min={0}
            step="1"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3"
          />
        </Label>
        <Label className="space-y-1.5 text-sm">
          <span className="font-medium">{label("occurredAt")}</span>
          <Input
            type="date"
            required
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3"
          />
        </Label>
        <Label className="space-y-1.5 text-sm">
          <span className="font-medium">{label("evidenceUrl")}</span>
          <Input
            type="url"
            value={evidenceUrl}
            onChange={(event) => setEvidenceUrl(event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3"
          />
        </Label>
        <Label className="space-y-1.5 text-sm sm:col-span-2">
          <span className="font-medium">{label("consentReference")}</span>
          <Input
            maxLength={200}
            value={consentReference}
            onChange={(event) => setConsentReference(event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3"
          />
        </Label>
        <div className="flex items-end sm:col-span-2 xl:col-span-4">
          <Button
            type="submit"
            disabled={saving || !name.trim()}
            className="h-10 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {saving ? label("saving") : label("save")}
          </Button>
        </div>
      </form>

      {streams.length === 0 ? (
        <p className="text-sm text-muted-foreground">{label("empty")}</p>
      ) : (
        <ul className="space-y-2">
          {streams.map((stream) => (
            <li
              key={stream.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">{stream.name}</p>
                <p className="text-xs text-muted-foreground">
                  {label("kinds." + stream.kind)} · {label("statuses." + stream.status)} ·{" "}
                  {new Date(stream.occurredAt).toLocaleDateString()}
                  {stream.consentReference
                    ? ` · ${label("consentReference")}: ${stream.consentReference}`
                    : ""}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="tabular-nums">
                  {stream.amount === null ? "N/A" : money.format(stream.amount)}
                </span>
                {stream.evidenceUrl ? (
                  <a
                    href={stream.evidenceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-primary hover:underline"
                  >
                    {label("evidence")}
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
