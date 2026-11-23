import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { Button } from "@/component/ui/button";
import { Input } from "@/component/ui/input";
import { Textarea } from "@/component/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/component/ui/select";
import { Label } from "@/component/ui/label";

type Channel = { id: string; title: string };
type Video = {
  id: string;
  topic: string;
  title: string | null;
  status: string;
};
type Asset = {
  id: string;
  title: string;
  sourceName: string;
  sourceUrl: string;
  assetUrl: string;
  licenseType: string;
  commercialUse: boolean;
  effectiveStatus: string;
  rightsEvidenceUrl: string | null;
};
type QualityCheck = {
  id: string;
  label: string;
  passed: boolean;
  score: number;
  max: number;
  detail: string;
  recommendation?: string;
};
type Variant = {
  id: string;
  experimentId: string | null;
  concept: string;
  versionLabel: string | null;
  titleSuggestion: string | null;
  visualHook: string | null;
  rationale: string | null;
  prompt: string;
  isSelected: boolean;
  previewUrl: string;
  provider?: string | null;
  model?: string | null;
  createdAt: string;
  quality?: {
    score: number;
    passed: boolean;
    summary: string;
    checks: QualityCheck[];
    vision?: {
      status: "ok" | "unavailable" | "error";
      score: number | null;
      passed: boolean | null;
      summary: string;
      checks: Array<{ id: string; label: string; score: number; reason: string }>;
      provider?: string;
      model?: string;
      error?: string;
    };
  };
};
type Revenue = {
  channel: { title: string };
  startDate: string;
  endDate: string;
  current: {
    views: string;
    estimatedRevenue: number | null;
    estimatedAdRevenue: number | null;
    rpm: number | null;
    adRpm: number | null;
    daysWithRevenue: number;
  };
  previous: { views: string; estimatedRevenue: number | null };
  revenueChangePct: number | null;
  adRevenueChangePct: number | null;
  daily: Array<{
    date: string;
    views: string;
    estimatedRevenue: number | null;
    estimatedAdRevenue: number | null;
  }>;
  limitations: string[];
};
const money = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const compact = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const dateValue = (ago: number) => {
  const date = new Date();
  date.setDate(date.getDate() - ago);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};
const NOT_AVAILABLE = "N/A";
const moneyValue = (value: number | null) => (value === null ? NOT_AVAILABLE : money.format(value));
const percent = (value: number | null) =>
  value === null ? NOT_AVAILABLE : (value > 0 ? "+" : "") + value.toFixed(1) + "%";
const licenseOptions = [
  ["unknown", "Unknown"],
  ["public_domain", "Public domain"],
  ["cc0", "CC0"],
  ["cc_by", "CC BY"],
  ["cc_by_sa", "CC BY-SA"],
  ["commercial_stock", "Commercial stock"],
  ["editorial_only", "Editorial only"],
  ["cc_by_nc", "CC BY-NC"],
  ["cc_by_nd", "CC BY-ND"],
  ["custom", "Custom"],
];
const sourceCategoryOptions = [
  ["unknown", "Unknown"],
  ["original", "Original footage"],
  ["licensed_stock", "Licensed stock"],
  ["creator_contribution", "Authorized creator contribution"],
  ["cc_commercial", "CC commercial-use"],
  ["public_domain", "Public domain"],
  ["ai_generated", "AI-generated"],
  ["animation", "Animation"],
  ["charts", "Charts"],
  ["music", "Music"],
  ["sfx", "Sound effects"],
];

export function CreatorStudioDashboard() {
  const t = useT("dashboard");
  const label = (key: string) => t("creatorStudio." + key);
  const [tab, setTab] = useState<"revenue" | "footage" | "thumbnails">("revenue");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [channelId, setChannelId] = useState("");
  const [startDate, setStartDate] = useState(() => dateValue(30));
  const [endDate, setEndDate] = useState(() => dateValue(2));
  const [revenue, setRevenue] = useState<Revenue | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [reviewQueue, setReviewQueue] = useState<Asset[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [projectId, setProjectId] = useState("");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [prompt, setPrompt] = useState("");
  const [footage, setFootage] = useState({
    title: "",
    sourceName: "",
    sourceCategory: "unknown",
    sourceUrl: "",
    assetUrl: "",
    licenseType: "unknown",
    commercialUse: false,
    modificationAllowed: false,
    attributionRequired: false,
    attributionText: "",
    rightsEvidenceUrl: "",
    rightsEvidenceNotes: "",
    restrictions: "",
    expiresAt: "",
  });

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("/api/youtube/channels", { cache: "no-store" }).then(async (r) => {
        const p = await r.json();
        if (!r.ok) throw new Error(p.error);
        return p;
      }),
      fetch("/api/video", { cache: "no-store" }).then(async (r) => {
        const p = await r.json();
        if (!r.ok) throw new Error(p.error);
        return p;
      }),
    ])
      .then(([channelsPayload, videoPayload]) => {
        if (!alive) return;
        const channelList = (channelsPayload.channels ?? []) as Channel[];
        setChannels(channelList);
        setChannelId(channelList[0]?.id ?? "");
        const completed = ((videoPayload.list ?? []) as Video[]).filter((v) => v.status === "done");
        setVideos(completed);
        setProjectId(completed[0]?.id ?? "");
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : label("loadFailed"));
      });
    return () => {
      alive = false;
    };
  }, []);

  async function loadFootage() {
    const response = await fetch("/api/studio?resource=footage", {
      cache: "no-store",
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || label("loadFailed"));
    setAssets(payload.assets ?? []);
    setReviewQueue(payload.reviewQueue ?? []);
  }
  async function loadVariants(id: string) {
    if (!id) {
      setVariants([]);
      return;
    }
    const response = await fetch(
      "/api/studio?resource=thumbnails&projectId=" + encodeURIComponent(id),
      { cache: "no-store" }
    );
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || label("loadFailed"));
    setVariants(payload.variants ?? []);
  }
  useEffect(() => {
    if (tab === "footage")
      void loadFootage().catch((e) =>
        setError(e instanceof Error ? e.message : label("loadFailed"))
      );
  }, [tab]);
  useEffect(() => {
    if (tab === "thumbnails")
      void loadVariants(projectId).catch((e) =>
        setError(e instanceof Error ? e.message : label("loadFailed"))
      );
  }, [tab, projectId]);

  async function loadRevenue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!channelId || startDate > endDate) return;
    setBusy(true);
    setError("");
    setRevenue(null);
    try {
      const query = new URLSearchParams({
        resource: "revenue",
        channelId,
        startDate,
        endDate,
      });
      const response = await fetch("/api/studio?" + query.toString(), {
        cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || label("reportFailed"));
      setRevenue(payload as Revenue);
    } catch (e) {
      setError(e instanceof Error ? e.message : label("reportFailed"));
    } finally {
      setBusy(false);
    }
  }
  async function addFootage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = {
        ...footage,
        attributionText: footage.attributionText || undefined,
        rightsEvidenceUrl: footage.rightsEvidenceUrl || undefined,
        rightsEvidenceNotes: footage.rightsEvidenceNotes || undefined,
        restrictions: footage.restrictions || undefined,
        expiresAt: footage.expiresAt
          ? new Date(footage.expiresAt + "T00:00:00.000Z").toISOString()
          : null,
      };
      const response = await fetch("/api/studio?resource=footage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || label("saveFailed"));
      setFootage({
        title: "",
        sourceName: "",
        sourceCategory: "unknown",
        sourceUrl: "",
        assetUrl: "",
        licenseType: "unknown",
        commercialUse: false,
        modificationAllowed: false,
        attributionRequired: false,
        attributionText: "",
        rightsEvidenceUrl: "",
        rightsEvidenceNotes: "",
        restrictions: "",
        expiresAt: "",
      });
      await loadFootage();
    } catch (e) {
      setError(e instanceof Error ? e.message : label("saveFailed"));
    } finally {
      setBusy(false);
    }
  }
  async function reviewFootage(id: string, reviewStatus: "approved" | "rejected") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/studio?resource=footage", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, reviewStatus }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || label("reviewFailed"));
      await loadFootage();
    } catch (e) {
      setError(e instanceof Error ? e.message : label("reviewFailed"));
    } finally {
      setBusy(false);
    }
  }
  async function deleteFootage(id: string) {
    if (!window.confirm(label("deleteConfirm"))) return;
    const response = await fetch("/api/studio?resource=footage", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!response.ok) {
      setError(label("deleteFailed"));
      return;
    }
    await loadFootage();
  }
  async function generateThumbnail(mode: "single" | "three_concepts") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/studio?resource=thumbnails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoProjectId: projectId, prompt, mode }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || label("generateFailed"));
      setPrompt("");
      await loadVariants(projectId);
    } catch (e) {
      setError(e instanceof Error ? e.message : label("generateFailed"));
    } finally {
      setBusy(false);
    }
  }
  function exportThumbnails() {
    if (!projectId) return;
    const url =
      "/api/studio?resource=thumbnails&projectId=" + encodeURIComponent(projectId) + "&export=json";
    window.open(url, "_blank", "noopener,noreferrer");
  }
  async function selectThumbnail(variantId: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/studio?resource=thumbnails", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || label("selectFailed"));
      await loadVariants(projectId);
    } catch (e) {
      setError(e instanceof Error ? e.message : label("selectFailed"));
    } finally {
      setBusy(false);
    }
  }
  async function deleteThumbnail(id: string) {
    if (!window.confirm(label("deleteConfirm"))) return;
    const response = await fetch("/api/studio?resource=thumbnails&id=" + encodeURIComponent(id), {
      method: "DELETE",
    });
    if (!response.ok) {
      setError(label("deleteFailed"));
      return;
    }
    await loadVariants(projectId);
  }
  const updateFootage = (key: string, value: string | boolean) =>
    setFootage((old) => ({ ...old, [key]: value }));

  const uploadEvidence = async (file: File | undefined) => {
    if (!file) return;
    setUploadingEvidence(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/rights-evidence", { method: "POST", body: form });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) throw new Error(data.error ?? "Gagal mengunggah bukti.");
      updateFootage("rightsEvidenceUrl", data.url);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Gagal mengunggah bukti.");
    } finally {
      setUploadingEvidence(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">{label("title")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{label("subtitle")}</p>
      </header>
      <div className="flex flex-wrap gap-2" role="tablist">
        {(["revenue", "footage", "thumbnails"] as const).map((key) => (
          <Button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => {
              setTab(key);
              setError("");
            }}
            className={
              tab === key
                ? "h-10 rounded-md bg-primary px-4 text-sm text-primary-foreground"
                : "h-10 rounded-md px-4 text-sm"
            }
          >
            {label(key + "Tab")}
          </Button>
        ))}
      </div>
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {tab === "revenue" ? (
        <section className="space-y-4">
          <form
            onSubmit={loadRevenue}
            className="grid gap-3 rounded-xl bg-card p-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Label className="space-y-2 text-sm">
              <span>{label("channel")}</span>
              <Select value={channelId} onValueChange={setChannelId}>
                <SelectTrigger className="h-10 w-full">
                  <SelectValue placeholder={label("videoProject")} />
                </SelectTrigger>
                <SelectContent>
                  {channels.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Label>
            <Label className="space-y-2 text-sm">
              <span>{label("startDate")}</span>
              <Input
                type="date"
                value={startDate}
                max={endDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </Label>
            <Label className="space-y-2 text-sm">
              <span>{label("endDate")}</span>
              <Input
                type="date"
                value={endDate}
                min={startDate}
                max={dateValue(1)}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </Label>
            <div className="flex items-end">
              <Button
                disabled={busy || !channelId || startDate > endDate}
                className="h-10 w-full rounded-md bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50"
              >
                {busy ? label("loading") : label("loadRevenue")}
              </Button>
            </div>
          </form>
          {!channels.length ? (
            <p className="rounded-lg p-4 text-sm text-muted-foreground">
              {label("connectYouTube")}
            </p>
          ) : null}
          {revenue ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="text-lg font-semibold">{revenue.channel.title}</h2>
                <p className="text-xs text-muted-foreground">
                  {revenue.startDate} - {revenue.endDate} · {revenue.current.daysWithRevenue}{" "}
                  {label("daysData")}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric
                  label={label("estimatedRevenue")}
                  value={moneyValue(revenue.current.estimatedRevenue)}
                  note={label("change") + ": " + percent(revenue.revenueChangePct)}
                />
                <Metric
                  label={label("adRevenue")}
                  value={moneyValue(revenue.current.estimatedAdRevenue)}
                  note={label("change") + ": " + percent(revenue.adRevenueChangePct)}
                />
                <Metric
                  label={label("rpm")}
                  value={moneyValue(revenue.current.rpm)}
                  note={label("rpmHint")}
                />
                <Metric
                  label={label("adRpm")}
                  value={moneyValue(revenue.current.adRpm)}
                  note={label("rpmHint")}
                />
                <Metric
                  label={label("views")}
                  value={compact.format(BigInt(revenue.current.views))}
                />
                <Metric
                  label={label("previousRevenue")}
                  value={moneyValue(revenue.previous.estimatedRevenue)}
                  note={
                    label("previousViews") + ": " + compact.format(BigInt(revenue.previous.views))
                  }
                />
              </div>
              {revenue.daily.length ? (
                <div className="overflow-x-auto rounded-lg">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="bg-muted/60 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-3">{label("date")}</th>
                        <th className="px-3 py-3">{label("views")}</th>
                        <th className="px-3 py-3">{label("estimatedRevenue")}</th>
                        <th className="px-3 py-3">{label("adRevenue")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-foreground/10">
                      {[...revenue.daily].reverse().map((row) => (
                        <tr key={row.date}>
                          <td className="px-3 py-3">{row.date}</td>
                          <td className="px-3 py-3 tabular-nums">
                            {compact.format(BigInt(row.views))}
                          </td>
                          <td className="px-3 py-3 tabular-nums">
                            {moneyValue(row.estimatedRevenue)}
                          </td>
                          <td className="px-3 py-3 tabular-nums">
                            {moneyValue(row.estimatedAdRevenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-lg p-4 text-sm text-muted-foreground">
                  {label("noRevenueRows")}
                </p>
              )}
              <div className="rounded-lg bg-muted/20 p-4">
                <h3 className="mb-2 text-sm font-semibold">{label("limitations")}</h3>
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                  {revenue.limitations.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "footage" ? (
        <section className="space-y-5">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
            {label("rightsNotice")}
          </div>
          <form onSubmit={addFootage} className="grid gap-3 rounded-xl bg-card p-4 md:grid-cols-2">
            <Field label={label("assetTitle")}>
              <Input
                required
                value={footage.title}
                onChange={(e) => updateFootage("title", e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </Field>
            <Field label={label("sourceName")}>
              <Input
                required
                value={footage.sourceName}
                onChange={(e) => updateFootage("sourceName", e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </Field>
            <Field label={label("sourceCategory")}>
              <Select
                value={footage.sourceCategory}
                onValueChange={(value) => updateFootage("sourceCategory", value)}
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sourceCategoryOptions.map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={label("sourceUrl")}>
              <Input
                required
                type="url"
                placeholder="https://"
                value={footage.sourceUrl}
                onChange={(e) => updateFootage("sourceUrl", e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </Field>
            <Field label={label("assetUrl")}>
              <Input
                required
                type="url"
                placeholder="https://"
                value={footage.assetUrl}
                onChange={(e) => updateFootage("assetUrl", e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </Field>
            <Field label={label("license")}>
              <Select
                value={footage.licenseType}
                onValueChange={(value) => updateFootage("licenseType", value)}
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {licenseOptions.map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={label("evidenceUrl")}>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="url"
                  placeholder="https://"
                  value={footage.rightsEvidenceUrl}
                  onChange={(e) => updateFootage("rightsEvidenceUrl", e.target.value)}
                  className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3"
                />
                <Input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  aria-label={label("uploadEvidence")}
                  disabled={uploadingEvidence}
                  onChange={(e) => void uploadEvidence(e.target.files?.[0])}
                  className="h-10 max-w-56"
                />
              </div>
            </Field>
            <Field label={label("evidenceNotes")}>
              <Textarea
                value={footage.rightsEvidenceNotes}
                onChange={(e) => updateFootage("rightsEvidenceNotes", e.target.value)}
                className="min-h-20 w-full rounded-md border border-input bg-background p-3"
              />
            </Field>
            <Field label={label("restrictions")}>
              <Input
                value={footage.restrictions}
                onChange={(e) => updateFootage("restrictions", e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </Field>
            <Field label={label("expiresAt")}>
              <Input
                type="date"
                value={footage.expiresAt}
                onChange={(e) => updateFootage("expiresAt", e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </Field>
            <div className="flex flex-wrap items-center gap-4 text-sm md:col-span-2">
              <Label className="flex items-center gap-2">
                <Input
                  type="checkbox"
                  checked={footage.commercialUse}
                  onChange={(e) => updateFootage("commercialUse", e.target.checked)}
                />
                {label("commercialUse")}
              </Label>
              <Label className="flex items-center gap-2">
                <Input
                  type="checkbox"
                  checked={footage.modificationAllowed}
                  onChange={(e) => updateFootage("modificationAllowed", e.target.checked)}
                />
                {label("modifications")}
              </Label>
              <Label className="flex items-center gap-2">
                <Input
                  type="checkbox"
                  checked={footage.attributionRequired}
                  onChange={(e) => updateFootage("attributionRequired", e.target.checked)}
                />
                {label("attribution")}
              </Label>
            </div>
            <div className="md:col-span-2">
              <Button
                disabled={busy}
                className="h-10 rounded-md bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50"
              >
                {label("registerFootage")}
              </Button>
            </div>
          </form>
          {reviewQueue.length ? (
            <div className="space-y-3">
              <h2 className="text-lg font-semibold">{label("reviewQueue")}</h2>
              {reviewQueue.map((asset) => (
                <article
                  key={asset.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg p-3"
                >
                  <div>
                    <p className="font-medium">{asset.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {asset.sourceName} · {asset.licenseType} ·{" "}
                      {asset.rightsEvidenceUrl
                        ? label("evidenceAttached")
                        : label("evidenceMissing")}
                    </p>
                    <a
                      href={asset.rightsEvidenceUrl || asset.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-primary underline"
                    >
                      {label("openEvidence")}
                    </a>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      disabled={busy || !asset.rightsEvidenceUrl || asset.licenseType === "unknown"}
                      onClick={() => reviewFootage(asset.id, "approved")}
                      className="h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-40"
                    >
                      {label("approve")}
                    </Button>
                    <Button
                      disabled={busy}
                      onClick={() => reviewFootage(asset.id, "rejected")}
                      className="h-9 rounded-md px-3 text-sm"
                    >
                      {label("reject")}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          ) : null}
          <div className="space-y-3">
            <h2 className="text-lg font-semibold">{label("myFootage")}</h2>
            {assets.length === 0 ? (
              <p className="rounded-lg p-4 text-sm text-muted-foreground">{label("noFootage")}</p>
            ) : (
              <div className="overflow-x-auto rounded-lg">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="bg-muted/60 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-3">{label("assetTitle")}</th>
                      <th className="px-3 py-3">{label("license")}</th>
                      <th className="px-3 py-3">{label("commercialUse")}</th>
                      <th className="px-3 py-3">{label("status")}</th>
                      <th className="px-3 py-3">{label("actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-foreground/10">
                    {assets.map((asset) => (
                      <tr key={asset.id}>
                        <td className="px-3 py-3">
                          <p className="font-medium">{asset.title}</p>
                          <a
                            href={asset.assetUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-primary underline"
                          >
                            {asset.sourceName}
                          </a>
                        </td>
                        <td className="px-3 py-3">{asset.licenseType}</td>
                        <td className="px-3 py-3">
                          {asset.commercialUse ? label("yes") : label("no")}
                        </td>
                        <td className="px-3 py-3">{asset.effectiveStatus}</td>
                        <td className="px-3 py-3">
                          <Button
                            onClick={() => deleteFootage(asset.id)}
                            className="text-xs text-destructive underline"
                          >
                            {label("delete")}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {tab === "thumbnails" ? (
        <section className="space-y-4">
          {videos.length === 0 ? (
            <p className="rounded-lg p-4 text-sm text-muted-foreground">
              {label("noCompletedVideo")}
            </p>
          ) : (
            <div className="space-y-3 rounded-xl bg-card p-4">
              <Field label={label("videoProject")}>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger className="h-10 w-full">
                    <SelectValue placeholder={label("videoProject")} />
                  </SelectTrigger>
                  <SelectContent>
                    {videos.map((video) => (
                      <SelectItem key={video.id} value={video.id}>
                        {video.title || video.topic}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={label("creativeDirection")}>
                <Textarea
                  required
                  minLength={8}
                  maxLength={900}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={label("promptPlaceholder")}
                  className="min-h-24 w-full rounded-md border border-input bg-background p-3"
                />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">{label("generationNote")}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={busy || !projectId || prompt.trim().length < 8}
                    onClick={() => generateThumbnail("single")}
                    className="h-10 rounded-md px-4 text-sm disabled:opacity-50"
                  >
                    {busy ? label("generating") : label("generate")}
                  </Button>
                  <Button
                    type="button"
                    disabled={busy || !projectId || prompt.trim().length < 8}
                    onClick={() => generateThumbnail("three_concepts")}
                    className="h-10 rounded-md bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50"
                  >
                    {busy ? label("generating") : label("generateThreeConcepts")}
                  </Button>
                </div>
              </div>
            </div>
          )}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{label("variations")}</h2>
              <Button
                type="button"
                onClick={exportThumbnails}
                disabled={!projectId || variants.length === 0}
                className="h-9 rounded-md px-3 text-sm disabled:opacity-50"
              >
                {label("exportJson")}
              </Button>
            </div>
            {variants.length === 0 ? (
              <p className="rounded-lg p-4 text-sm text-muted-foreground">{label("noVariants")}</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {variants.map((v) => (
                  <article key={v.id} className="overflow-hidden rounded-xl bg-card">
                    <img
                      src={v.previewUrl}
                      alt={label("thumbnailAlt")}
                      className="aspect-video w-full object-cover"
                    />
                    <div className="space-y-2 p-3">
                      <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                        <span className="rounded-full px-2 py-0.5">
                          {label("conceptLabel")}: {v.concept}
                        </span>
                        {v.versionLabel ? (
                          <span className="rounded-full px-2 py-0.5">{v.versionLabel}</span>
                        ) : null}
                      </div>
                      {v.quality ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-medium">
                              {label("qualityScore")}: {v.quality.score}/100
                            </span>
                            <span
                              className={
                                v.quality.passed
                                  ? "rounded-full bg-primary/10 px-2 py-0.5 text-primary"
                                  : "rounded-full bg-destructive/10 px-2 py-0.5 text-destructive"
                              }
                            >
                              {v.quality.passed ? label("qualityPass") : label("qualityReview")}
                            </span>
                          </div>
                          <details className="text-[11px] text-muted-foreground">
                            <summary className="cursor-pointer">{label("qualityDetails")}</summary>
                            <ul className="mt-1 space-y-0.5">
                              {v.quality.checks.map((check) => (
                                <li key={check.id}>
                                  {check.passed ? "✓" : "•"} {check.label}: {check.score}/
                                  {check.max} - {check.detail}
                                  {check.recommendation ? ` (${check.recommendation})` : ""}
                                </li>
                              ))}
                            </ul>
                          </details>
                          {v.quality.vision ? (
                            <div className="pt-1 text-[11px] text-muted-foreground">
                              <span className="font-medium">{label("visionLabel")}:</span>{" "}
                              {v.quality.vision.status === "ok" && v.quality.vision.score !== null
                                ? `${v.quality.vision.score}/100`
                                : label("visionUnavailable")}
                              {" - "}
                              {v.quality.vision.summary}
                              {v.quality.vision.checks.length > 0 ? (
                                <details className="mt-1">
                                  <summary className="cursor-pointer">
                                    {label("visionDetails")}
                                  </summary>
                                  <ul className="mt-1 space-y-0.5">
                                    {v.quality.vision.checks.map((check) => (
                                      <li key={check.id}>
                                        {check.label}: {check.score}/100 - {check.reason}
                                      </li>
                                    ))}
                                  </ul>
                                </details>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                      {v.titleSuggestion ? (
                        <p className="text-sm font-medium">
                          <span className="text-muted-foreground">
                            {label("titleSuggestion")}:{" "}
                          </span>
                          {v.titleSuggestion}
                        </p>
                      ) : null}
                      {v.visualHook ? (
                        <p className="text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {label("visualHook")}:{" "}
                          </span>
                          {v.visualHook}
                        </p>
                      ) : null}
                      {v.rationale ? (
                        <p className="text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {label("rationale")}:{" "}
                          </span>
                          {v.rationale}
                        </p>
                      ) : null}
                      <p className="line-clamp-2 text-xs text-muted-foreground">{v.prompt}</p>
                      <div className="flex items-center gap-2">
                        {v.isSelected ? (
                          <span className="inline-flex rounded-full bg-primary/10 px-2 py-1 text-xs text-primary">
                            {label("selected")}
                          </span>
                        ) : (
                          <Button
                            disabled={busy}
                            onClick={() => selectThumbnail(v.id)}
                            className="h-9 rounded-md px-3 text-sm"
                          >
                            {label("selectFinal")}
                          </Button>
                        )}
                        <Button
                          onClick={() => deleteThumbnail(v.id)}
                          className="text-xs text-destructive underline"
                        >
                          {label("delete")}
                        </Button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 text-xl font-semibold tabular-nums">{value}</p>
      {note ? <p className="mt-1 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Label className="block space-y-2 text-sm">
      <span>{label}</span>
      {children}
    </Label>
  );
}
