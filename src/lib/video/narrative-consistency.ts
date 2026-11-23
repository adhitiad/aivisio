export type NarrativeScene = {
  narration?: string | null;
  title?: string | null;
};

const STOP = new Set([
  "Ini",
  "Itu",
  "Pada",
  "Hari",
  "Video",
  "Kita",
  "Kami",
  "Mereka",
  "Yang",
  "Dengan",
  "Untuk",
  "Dari",
  "The",
  "This",
  "That",
  "And",
  "Into",
  "Aiviso",
]);

function entities(scene: NarrativeScene): Set<string> {
  const text = `${scene.title ?? ""} ${scene.narration ?? ""}`;
  const matches = text.match(/\b[A-Z][a-z]{2,}\b/g) ?? [];
  return new Set(matches.filter((token) => !STOP.has(token)));
}

/** Deterministic drift check: adjacent scenes should reuse at least one entity. */
export function analyzeNarrativeConsistency(scenes: NarrativeScene[]): string[] {
  const issues: string[] = [];
  for (let i = 1; i < scenes.length; i++) {
    const previous = entities(scenes[i - 1]!);
    const current = entities(scenes[i]!);
    if (previous.size === 0 || current.size === 0) continue;
    const shared = Array.from(current).filter((token) => previous.has(token));
    if (shared.length === 0) {
      issues.push(
        `Scene ${i} dan ${i + 1} tidak memiliki entitas bersama; narasi berisiko kehilangan konsistensi.`
      );
    }
  }
  return issues;
}
