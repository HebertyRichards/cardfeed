export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString("base64");
}

// Local dev storage (e.g. SeaweedFS on 127.0.0.1:8333) serves audio over HTTP; never allow this in production.
export function resolveDevAudioOrigin(
  rawOrigin: string | undefined,
  isProduction: boolean,
): string | null {
  if (isProduction || !rawOrigin) {
    return null;
  }

  const trimmed = rawOrigin.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:") {
    return null;
  }

  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
    return null;
  }

  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    trimmed !== parsed.origin
  ) {
    return null;
  }

  return parsed.origin;
}

export function buildContentSecurityPolicy(
  nonce: string,
  options?: { isDev?: boolean; isProduction?: boolean; audioOrigin?: string },
): string {
  const isDev = options?.isDev ?? process.env.NODE_ENV === "development";
  const isProduction =
    options?.isProduction ??
    (options?.isDev !== undefined
      ? !options.isDev
      : process.env.NODE_ENV === "production");
  const extraAudioOrigin = resolveDevAudioOrigin(
    options?.audioOrigin,
    isProduction,
  );
  const mediaSrc = extraAudioOrigin
    ? `media-src 'self' https: blob: ${extraAudioOrigin}`
    : "media-src 'self' https: blob:";

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    mediaSrc,
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  if (!isDev) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}
