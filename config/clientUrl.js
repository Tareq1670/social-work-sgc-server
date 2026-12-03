// Single source of truth for the deployed client origin.
//
// Better Auth lives only in the Next.js client; this API verifies JWTs by
// fetching that origin's JWKS. CLIENT_URL must therefore be the public,
// single, absolute https Vercel origin — a comma-separated list would build
// an invalid JWKS URL and break the server at import time.
const raw = process.env.CLIENT_URL?.trim().replace(/\/+$/, "");

if (!raw) {
  throw new Error(
    "CLIENT_URL is required: set it to the public Vercel origin (e.g. https://your-app.vercel.app)."
  );
}

let parsed;
try {
  parsed = new URL(raw);
} catch {
  throw new Error(`CLIENT_URL must be an absolute URL, got: ${raw}`);
}

if (
  parsed.protocol !== "https:" &&
  parsed.hostname !== "localhost" &&
  parsed.hostname !== "127.0.0.1"
) {
  throw new Error(`CLIENT_URL must use https in production, got: ${raw}`);
}

export const CLIENT_URL = raw;
export const JWKS_URL = new URL(`${raw}/api/auth/jwks`);
