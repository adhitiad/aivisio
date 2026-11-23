import path from "path";

/** Root media hanya dipakai di server (pipeline dan route file). */
export const MEDIA_ROOT = path.join(process.cwd(), "media", "videos");

export function projectDir(id: string): string {
  return path.join(MEDIA_ROOT, id);
}
