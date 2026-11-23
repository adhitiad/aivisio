const NUMERIC =
  /\b\d+(?:[.,]\d+)?\s*(?:%|persen|percent|juta|ribu|miliar|billion|million|jam|hours?|views?)/gi;

/**
 * Deterministic fact-check against the research digest that was injected into
 * the planner. A numeric claim absent from the digest cannot be treated as
 * evidenced, even if the scene contains a citation placeholder.
 */
export function factCheckAgainstDigest(
  scenes: Array<{ narration?: string | null }>,
  digest: string | undefined
): string[] {
  if (!digest) return ["Tidak ada digest riset terverifikasi untuk memeriksa klaim numerik."];
  const issues: string[] = [];
  scenes.forEach((scene, index) => {
    const values = Array.from(new Set((scene.narration ?? "").match(NUMERIC) ?? []));
    for (const value of values) {
      const normalized = value.toLowerCase().replace(/\s+/g, " ");
      if (!digest.toLowerCase().includes(normalized)) {
        issues.push(
          `Scene ${index + 1}: angka "${value}" tidak ditemukan pada sumber riset yang terverifikasi.`
        );
      }
    }
  });
  return issues;
}
