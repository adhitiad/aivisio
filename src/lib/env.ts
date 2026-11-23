/**
 * Sumber tunggal konfigurasi lingkungan untuk AIVISO.
 *
 * - Server: memuat `.env` lalu `.env.local` (override) via dotenv.
 * - Validasi variabel wajib; jika file env tidak ada dan variabel wajib hilang,
 *   lempar pesan jelas (bukan kegagalan diam).
 * - CI boleh menyediakan env var langsung tanpa file; validasi hanya mengecek nilai akhir.
 * - Client: hanya membaca process.env/import.meta.env (tanpa node:fs/dotenv).
 */

const isServer = typeof window === "undefined";
const foundFiles: string[] = [];

if (isServer) {
  const [{ config: loadDotenv }, { existsSync }, { resolve }] = await Promise.all([
    import("dotenv"),
    import("node:fs"),
    import("node:path"),
  ]);
  const cwd = process.cwd();
  const envFiles = [".env", ".env.local"] as const;
  for (const file of envFiles) {
    const path = resolve(cwd, file);
    if (existsSync(path)) {
      foundFiles.push(file);
      loadDotenv({ path, override: file === ".env.local" });
    }
  }

  const REQUIRED_VARS = ["DATABASE_URL", "BETTER_AUTH_SECRET"] as const;
  const missing = REQUIRED_VARS.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    const fileList = foundFiles.length > 0 ? foundFiles.join(", ") : "(tidak ada)";
    const message =
      foundFiles.length === 0
        ? `[env] File .env / .env.local tidak ditemukan di ${cwd}. ` +
          `Buat file .env (salin dari .env.example) atau set env var secara langsung. ` +
          `Variabel wajib yang hilang: ${missing.join(", ")}.`
        : `[env] Variabel wajib tidak ditemukan di ${fileList}: ${missing.join(", ")}. ` +
          `Periksa isi file env atau .env.example untuk daftar lengkap.`;
    throw new Error(message);
  }
}

export const env = {
  // Wajib
  DATABASE_URL: process.env.DATABASE_URL as string,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET as string,

  // Umum
  NODE_ENV: process.env.NODE_ENV ?? "development",
  SITE_URL: process.env.SITE_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
  LOG_LEVEL: process.env.LOG_LEVEL,

  // Auth
  BETTER_AUTH_URL_ALIAS: process.env.BETTER_AUTH_URL,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  FACEBOOK_CLIENT_ID: process.env.FACEBOOK_CLIENT_ID,
  FACEBOOK_CLIENT_SECRET: process.env.FACEBOOK_CLIENT_SECRET,
  OWNER_EMAILS: process.env.OWNER_EMAILS,

  // Database
  DATABASE_URL_ALIAS: process.env.DATABASE_URL,

  // Storage / queue
  REDIS_PROVIDER: process.env.REDIS_PROVIDER,
  REDIS_URL: process.env.REDIS_URL,
  UPSTASH_REDIS_URL: process.env.UPSTASH_REDIS_URL,
  REDIS_CLOUD_URL: process.env.REDIS_CLOUD_URL,
  VIDEO_QUEUE_KEY: process.env.VIDEO_QUEUE_KEY,
  NEON_STORAGE_ENDPOINT: process.env.NEON_STORAGE_ENDPOINT ?? process.env.AWS_ENDPOINT_URL_S3,
  NEON_STORAGE_BUCKET: process.env.NEON_STORAGE_BUCKET,
  AWS_ENDPOINT_URL_S3: process.env.AWS_ENDPOINT_URL_S3,
  AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
  AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY,
  AWS_REGION: process.env.AWS_REGION ?? process.env.NEON_STORAGE_REGION,
  NEON_STORAGE_REGION: process.env.NEON_STORAGE_REGION,
  STORAGE_REQUEST_TIMEOUT_MS: process.env.STORAGE_REQUEST_TIMEOUT_MS,

  // AI / provider
  YOUTUBE_DATA_API_KEY: process.env.YOUTUBE_DATA_API_KEY,
  CARTESIA_API_KEY: process.env.CARTESIA_API_KEY,
  CAMB_API_KEY: process.env.CAMB_API_KEY,
  INWORLD_API_KEY: process.env.INWORLD_API_KEY,
  CHATTERBOX_SPACE_URL: process.env.CHATTERBOX_SPACE_URL,

  // YouTube OAuth / token encryption
  YOUTUBE_OAUTH_CLIENT_ID: process.env.YOUTUBE_OAUTH_CLIENT_ID,
  YOUTUBE_OAUTH_CLIENT_SECRET: process.env.YOUTUBE_OAUTH_CLIENT_SECRET,
  YOUTUBE_OAUTH_REDIRECT_URI: process.env.YOUTUBE_OAUTH_REDIRECT_URI,
  YOUTUBE_TOKEN_ENCRYPTION_KEY: process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY,
  PROVIDER_ENCRYPTION_KEY: process.env.PROVIDER_ENCRYPTION_KEY,

  // YouTube cron / scheduler
  YOUTUBE_CRON_SECRET: process.env.YOUTUBE_CRON_SECRET,
  CRON_SECRET: process.env.CRON_SECRET,

  // Build metadata
  npm_package_version: process.env.npm_package_version,
} as const;

export function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(
      `[env] Variabel "${key}" tidak ditemukan di .env/.env.local. Lihat .env.example.`
    );
  }
  return value;
}

export function hasEnv(key: string): boolean {
  return Boolean(process.env[key]);
}

export const envFilesFound = foundFiles;
