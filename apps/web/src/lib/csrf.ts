import "server-only";
import { getSiteUrl } from "@/lib/site-url";

export type OriginCheckResult =
  | { ok: true }
  | {
      ok: false;
      reason: "missing_site_url" | "missing_origin" | "origin_mismatch";
    };

// Never fall back to Host or X-Forwarded-Host; only the configured SITE_URL is trusted.
export function verifyOrigin(
  originHeader: string | null,
  siteOrigin: string | null = getSiteUrl(),
): OriginCheckResult {
  if (!siteOrigin) {
    return { ok: false, reason: "missing_site_url" };
  }

  const raw = originHeader?.trim();
  if (!raw) {
    return { ok: false, reason: "missing_origin" };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, reason: "origin_mismatch" };
  }

  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.origin !== raw
  ) {
    return { ok: false, reason: "origin_mismatch" };
  }

  if (parsed.origin !== siteOrigin) {
    return { ok: false, reason: "origin_mismatch" };
  }

  return { ok: true };
}

export function verifyRequestOrigin(
  requestHeaders: Headers,
  siteOrigin: string | null = getSiteUrl(),
): OriginCheckResult {
  return verifyOrigin(requestHeaders.get("origin"), siteOrigin);
}
