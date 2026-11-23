/** Port E2E terpisah dari port dev/default agar tidak bentrok dengan tooling lokal. */
export const E2E_PORT = process.env.E2E_PORT ?? "3100";
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
/** CI/test-only cron secret; bukan kredensial produksi. */
export const E2E_CRON_SECRET = "e2e-only-youtube-cron-secret-0123456789abcdef";
