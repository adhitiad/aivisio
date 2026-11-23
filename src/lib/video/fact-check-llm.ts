import { chatComplete, type ChatMsg } from "@/lib/ai/router";

/**
 * Verifikasi klaim narasi terhadap digest riset memakai LLM.
 * Mengembalikan daftar masalah; bila LLM gagal, kembalikan empty array
 * supaya pipeline tetap memakai pemeriksaan deterministik saja.
 */
export async function verifyClaimsWithLlm(input: {
  scenes: Array<{ narration?: string | null }>;
  digest?: string;
  timeoutMs?: number;
}): Promise<string[]> {
  const scenes = input.scenes.filter((s) => s.narration?.trim());
  if (!scenes.length || !input.digest?.trim()) return [];

  const messages: ChatMsg[] = [
    {
      role: "system",
      content:
        "Kamu adalah pemeriksa fakta. Balas HANYA JSON array of string. " +
        'Contoh: ["Scene 1: angka 20% tidak ada di sumber"]. ' +
        "Jangan tulis teks lain. Jika semua klaim didukung, balas [].",
    },
    {
      role: "user",
      content:
        `SUMBER (digest riset):\n${input.digest.slice(0, 6000)}\n\n` +
        `NARASI:\n${scenes
          .map((s, i) => `${i + 1}. ${(s.narration ?? "").slice(0, 400)}`)
          .join("\n")}\n\n` +
        "Tandai hanya klaim faktik/angka yang TIDAK didukung sumber. Maksimal 10 isu.",
    },
  ];

  try {
    const raw = await chatComplete(messages, { timeoutMs: input.timeoutMs ?? 60_000 });
    const start = raw.indexOf("[");
    const end = raw.lastIndexOf("]");
    if (start < 0 || end <= start) return [];
    const parsed: unknown = JSON.parse(raw.slice(start, end + 1));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .slice(0, 10)
      .map((item) => `LLM: ${item.trim().slice(0, 300)}`);
  } catch {
    return [];
  }
}
