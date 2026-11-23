import { chatComplete } from "@/lib/ai/router";

export type ThumbnailConcept = {
  concept: "A" | "B" | "C" | "single";
  titleSuggestion: string;
  visualHook: string;
  rationale: string;
  imagePrompt: string;
};

export const THUMBNAIL_CONCEPTS: Array<"A" | "B" | "C"> = ["A", "B", "C"];

export function fallbackThumbnailConcepts(topic: string, direction: string): ThumbnailConcept[] {
  const base = (topic || direction).slice(0, 80);
  return [
    {
      concept: "A",
      titleSuggestion: `${base}: Fakta Utama`.slice(0, 80),
      visualHook: "Close-up subjek + angka besar kontras tinggi",
      rationale: "Fokus pada kejelasan nilai dan keterbacaan mobile.",
      imagePrompt: direction,
    },
    {
      concept: "B",
      titleSuggestion: `${base}: Sebelum vs Sesudah`.slice(0, 80),
      visualHook: "Komposisi kontras sebelum/sesudah dengan focal jelas",
      rationale: "Menunjukkan transformasi untuk memicu rasa penasaran.",
      imagePrompt: direction + " contrast before-after composition",
    },
    {
      concept: "C",
      titleSuggestion: `${base}: Momen Dramatis`.slice(0, 80),
      visualHook: "Ekspresi/aksi dramatis, background sederhana, warna berani",
      rationale: "Emosi kuat untuk CTR, tetap relevan dengan topik video.",
      imagePrompt: direction + " dramatic emotional focal moment",
    },
  ];
}

export async function planThumbnailConcepts(input: {
  topic: string;
  creativeDirection: string;
}): Promise<ThumbnailConcept[]> {
  try {
    const raw = await chatComplete(
      [
        {
          role: "system",
          content:
            "You are a YouTube thumbnail strategist. Return ONLY valid JSON array of exactly 3 objects. No markdown. Each object: concept ('A'|'B'|'C'), titleSuggestion (<=80 chars), visualHook (<=140 chars), rationale (<=200 chars), imagePrompt (<=500 chars, English, visual-only, no garbled text). Concepts must be meaningfully different and faithful to the actual video topic. Do not copy competitors.",
        },
        {
          role: "user",
          content: `Video topic: ${input.topic}\nCreative direction: ${input.creativeDirection}\nReturn JSON array.`,
        },
      ],
      { timeoutMs: 45_000 }
    );
    const jsonStart = raw.indexOf("[");
    const jsonEnd = raw.lastIndexOf("]");
    const parsed = JSON.parse(
      jsonStart >= 0 && jsonEnd > jsonStart ? raw.slice(jsonStart, jsonEnd + 1) : raw
    ) as unknown;
    if (!Array.isArray(parsed)) throw new Error("not array");
    const byConcept = new Map<string, Record<string, unknown>>();
    for (const item of parsed) {
      if (item && typeof item === "object")
        byConcept.set(String((item as any).concept ?? "").toUpperCase(), item as any);
    }
    return THUMBNAIL_CONCEPTS.map((concept, i) => {
      const item =
        byConcept.get(concept) ?? (parsed[i] as Record<string, unknown> | undefined) ?? {};
      const pick = (k: string, max: number, fallback: string) => {
        const v = typeof item[k] === "string" ? (item[k] as string).trim().slice(0, max) : "";
        return v || fallback;
      };
      const fallback = fallbackThumbnailConcepts(input.topic, input.creativeDirection)[i];
      return {
        concept,
        titleSuggestion: pick("titleSuggestion", 80, fallback.titleSuggestion),
        visualHook: pick("visualHook", 140, fallback.visualHook),
        rationale: pick("rationale", 200, fallback.rationale),
        imagePrompt: pick("imagePrompt", 500, fallback.imagePrompt),
      };
    });
  } catch {
    return fallbackThumbnailConcepts(input.topic, input.creativeDirection);
  }
}
