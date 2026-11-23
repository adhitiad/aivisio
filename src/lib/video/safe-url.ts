import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isPrivateOrReservedAddress } from "@/lib/provider-security";

/**
 * Validasi URL media footage sebelum diunduh server-side (anti-SSRF).
 * Mengizinkan HTTPS + query/hash (signed URL), memblokir host privat/lokal.
 */
export async function assertSafeMediaUrl(raw: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("URL media tidak valid.");
  }
  if (url.username || url.password) {
    throw new Error("URL media tidak boleh mengandung kredensial.");
  }
  if (url.protocol !== "https:") {
    throw new Error("URL media harus HTTPS.");
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".test")
  ) {
    throw new Error("Host lokal/privat tidak diizinkan untuk media footage.");
  }
  if (isIP(hostname) !== 0) {
    if (isPrivateOrReservedAddress(hostname)) {
      throw new Error("IP privat/reserved tidak diizinkan untuk media footage.");
    }
    return url.toString();
  }
  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error("Hostname media tidak dapat di-resolve.");
  }
  if (addresses.length === 0 || addresses.some((e) => isPrivateOrReservedAddress(e.address))) {
    throw new Error("Hostname media resolve ke alamat privat/reserved.");
  }
  return url.toString();
}
