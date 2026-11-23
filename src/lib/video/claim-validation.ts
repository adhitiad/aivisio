import type { SearchHit } from "./research";

export type ClaimValidationInput = {
  hits: SearchHit[];
  scenes: Array<{ narration?: string | null; citations?: string[] | null }>;
};

export type ClaimValidationResult = {
  unsupportedNumericClaims: string[];
  contradictions: string[];
};

const NUMERIC_CLAIM =
  /\b\d+(?:[.,]\d+)?\s*(?:%|persen|percent|juta|ribu|miliar|billion|million|jam|hours?|views?)/gi;

function valuesFor(text: string): string[] {
  return Array.from(
    new Set(
      (text.match(NUMERIC_CLAIM) ?? []).map((value) => value.toLowerCase().replace(/\s+/g, " "))
    )
  );
}

/** Deterministic citation/contradiction check. No LLM claim is trusted blindly. */
export function validateClaims(input: ClaimValidationInput): ClaimValidationResult {
  const sources = new Set(input.hits.map((hit) => hit.url));
  const unsupportedNumericClaims: string[] = [];
  const metricValues = new Map<string, Set<string>>();

  input.scenes.forEach((scene, index) => {
    const narration = scene.narration ?? "";
    const cited = (scene.citations ?? []).filter((url) => sources.has(url));
    const inlineUrls = Array.from(narration.matchAll(/https?:\/\/[^\s)]+/g)).map(
      (match) => match[0]
    );
    const hasSource = cited.length > 0 || inlineUrls.some((url) => sources.has(url));
    const values = valuesFor(narration);

    if (values.length > 0 && !hasSource) {
      unsupportedNumericClaims.push(
        `Scene ${index + 1}: klaim angka ${values.join(", ")} tanpa sitasi sumber terverifikasi.`
      );
    }

    for (const value of values) {
      const unit = value.replace(/[\d.,\s]/g, "");
      const bucket = metricValues.get(unit) ?? new Set<string>();
      bucket.add(value);
      metricValues.set(unit, bucket);
    }
  });

  const contradictions: string[] = [];
  for (const [unit, values] of metricValues) {
    if (values.size > 1) {
      contradictions.push(
        `Satuan ${unit} memiliki nilai bertentangan: ${Array.from(values).join(" vs ")}.`
      );
    }
  }

  return { unsupportedNumericClaims, contradictions };
}
