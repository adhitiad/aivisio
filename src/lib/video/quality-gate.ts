/**
 * M5 quality gate. A rendered video is only "production_ready" when narration,
 * fallback ratio, duration, and rights evidence all pass deterministic checks.
 */
export type QualityScene = {
  narration?: string | null;
  asset?: string | null;
};

export type ProductionQualityInput = {
  scenes: QualityScene[];
  durationSec: number;
  expectedDurationSec: number;
  rightsCleared: boolean;
  claimIssues?: string[];
  narrativeIssues?: string[];
};

export type ProductionQualityResult = {
  status: "production_ready" | "needs_review";
  reasons: string[];
};

const PLACEHOLDER = /^(lorem ipsum|placeholder|todo|narration|narrasi|scene\s*\d+|adegan\s*\d+)$/i;

export function isPlaceholderNarration(value: string | null | undefined): boolean {
  const text = (value ?? "").trim();
  if (text.length < 20) return true;
  if (PLACEHOLDER.test(text)) return true;
  return /^(https?:\/\/|\{\{|\{)/i.test(text);
}

export function evaluateProductionQuality(input: ProductionQualityInput): ProductionQualityResult {
  const reasons: string[] = [];

  if (input.scenes.length === 0) {
    reasons.push("Tidak ada scene yang berhasil dirakit.");
  }

  const placeholders = input.scenes.filter((scene) =>
    isPlaceholderNarration(scene.narration)
  ).length;
  if (placeholders > 0) {
    reasons.push(`${placeholders} scene memiliki narasi placeholder, kosong, atau terlalu pendek.`);
  }

  const fallbacks = input.scenes.filter((scene) => scene.asset === "fallback").length;
  if (input.scenes.length > 0 && fallbacks / input.scenes.length > 0.3) {
    reasons.push("Lebih dari 30% scene memakai fallback visual, bukan aset terverifikasi.");
  }

  const expected = Math.max(1, input.expectedDurationSec);
  if (
    Number.isFinite(input.durationSec) &&
    Math.abs(input.durationSec - expected) / expected > 0.25
  ) {
    reasons.push("Durasi final menyimpang lebih dari 25% dari target.");
  }

  if (!input.rightsCleared) {
    reasons.push("Hak penggunaan aset belum terverifikasi oleh reviewer berwenang.");
  }

  for (const issue of input.claimIssues ?? []) reasons.push(issue);
  for (const issue of input.narrativeIssues ?? []) reasons.push(issue);

  return {
    status: reasons.length === 0 ? "production_ready" : "needs_review",
    reasons,
  };
}
