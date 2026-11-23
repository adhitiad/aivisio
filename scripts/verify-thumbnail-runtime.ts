/**
 * Bukti runtime M6 — lapisan Object Storage.
 *
 * Menjalankan put -> head (verifikasi size + sha256) -> delete ke bucket Neon
 * yang dikonfigurasi di .env. Tidak memakai Z.AI dan tidak menghasilkan gambar.
 *
 * Jalankan: bun run scripts/verify-thumbnail-runtime.ts
 */
import "@/lib/env";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import {
  deleteObject,
  headObject,
  isNeonStorageConfigured,
  putBuffer,
} from "@/lib/storage/neon-object-storage";

function png(): Buffer {
  const head = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head, 0);
  head.write("IHDR", 12, "ascii");
  head.writeUInt32BE(1344, 16);
  head.writeUInt32BE(768, 20);
  return Buffer.concat([head, Buffer.alloc(1200, 7)]);
}

type Verdict = { name: string; ok: boolean; detail: string };
const verdicts: Verdict[] = [];

function report(name: string, ok: boolean, detail: string) {
  verdicts.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`);
}

async function verifyStorage() {
  if (!isNeonStorageConfigured()) {
    report("Neon Object Storage", false, "kredensial belum lengkap di .env");
    return;
  }
  const key = `media/_runtime-proof/${randomUUID()}.png`;
  const body = png();
  try {
    const uploaded = await putBuffer(key, body, "image/png");
    const head = await headObject(key);
    if (!head || head.size !== uploaded.size || head.sha256 !== uploaded.sha256) {
      report("Neon Object Storage", false, "verifikasi head gagal (size/sha256 tidak cocok)");
      return;
    }
    report(
      "Neon Object Storage",
      true,
      `put+head OK (${uploaded.size} byte, sha256 ${uploaded.sha256.slice(0, 12)}…, key ${key})`
    );
  } catch (error) {
    report(
      "Neon Object Storage",
      false,
      error instanceof Error ? error.message.slice(0, 200) : "error tak dikenal"
    );
  } finally {
    await deleteObject(key).catch(() => {});
  }
}

async function verifyImageProvider() {
  const active = await db.aiProvider.findFirst({
    where: { active: true, enabled: true },
    select: { key: true, baseUrl: true, model: true, apiKey: true },
  });
  if (!active || active.key === "zai-bawaan") {
    report(
      "Image-gen provider",
      false,
      "tidak ada provider aktif selain Z.AI (Z.AI tidak dipakai sesuai instruksi)"
    );
    return;
  }
  if (!active.baseUrl || !active.model || !active.apiKey) {
    report(
      "Image-gen provider",
      false,
      `provider ${active.key} aktif tetapi kredensial belum lengkap`
    );
    return;
  }
  report("Image-gen provider", true, `provider ${active.key} siap dipakai (${active.model})`);
}

await verifyStorage();
await verifyImageProvider();

const ok = verdicts.every((v) => v.ok);
console.log(`\nVERDICT: ${ok ? "LENGKAP" : "SEBAGIAN / BLOKED"}`);
if (!ok) {
  console.log(
    "Acceptance 3 konsep/title experiment belum bisa dibuktikan end-to-end: " +
      "generate gambar nyata membutuhkan provider image-gen aktif (bukan Z.AI)."
  );
}
process.exit(ok ? 0 : 1);
