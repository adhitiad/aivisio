export type SubtitleScene = {
  narration?: string | null;
  durationSec?: number | null;
};

function timestamp(seconds: number): string {
  const ms = Math.max(0, Math.floor(seconds * 1000));
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  const secs = Math.floor((ms % 60_000) / 1000);
  const millis = ms % 1000;
  return (
    [hours, minutes, secs].map((value) => String(value).padStart(2, "0")).join(":") +
    "," +
    String(millis).padStart(3, "0")
  );
}

function wrap(text: string, width = 42): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (current && current.length + word.length + 1 > width) {
      lines.push(current);
      current = word;
    } else {
      current = current ? current + " " + word : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Deterministic SRT from scene narration. Scene timing is fixed by SCENE_SEC in the pipeline. */
export function buildSrt(scenes: SubtitleScene[], sceneSec = 10, startAt = 0): string {
  let cursor = startAt;
  let cue = 0;
  const blocks: string[] = [];
  for (const scene of scenes) {
    const text = (scene.narration ?? "").trim();
    const duration = scene.durationSec ?? sceneSec;
    if (text) {
      cue++;
      blocks.push(
        `${cue}\n${timestamp(cursor)} --> ${timestamp(cursor + duration)}\n${wrap(text).join("\n")}\n`
      );
    }
    cursor += duration;
  }
  return blocks.join("\n");
}
