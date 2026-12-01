import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE_NAME = "cardfeed_session";
export const GOOGLE_STATE_COOKIE_NAME = "cardfeed_google_state";
export const GOOGLE_STATE_COOKIE_PATH = "/auth/google/callback";
export const GOOGLE_STATE_COOKIE_MAX_AGE_SECONDS = 600;

export type AuthCookieOptions = {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: string;
  expires?: Date;
  maxAge?: number;
};

function isSecureCookie(isProduction?: boolean): boolean {
  return isProduction ?? process.env.NODE_ENV === "production";
}

export function buildSessionCookieOptions(
  expiresAt: Date,
  options?: { isProduction?: boolean },
): AuthCookieOptions {
  return {
    httpOnly: true,
    secure: isSecureCookie(options?.isProduction),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  };
}

export function buildClearSessionCookieOptions(options?: {
  isProduction?: boolean;
}): AuthCookieOptions {
  return {
    httpOnly: true,
    secure: isSecureCookie(options?.isProduction),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  };
}

export function buildGoogleStateCookieOptions(options?: {
  isProduction?: boolean;
}): AuthCookieOptions {
  return {
    httpOnly: true,
    secure: isSecureCookie(options?.isProduction),
    sameSite: "lax",
    path: GOOGLE_STATE_COOKIE_PATH,
    maxAge: GOOGLE_STATE_COOKIE_MAX_AGE_SECONDS,
  };
}

export function buildClearGoogleStateCookieOptions(options?: {
  isProduction?: boolean;
}): AuthCookieOptions {
  return {
    httpOnly: true,
    secure: isSecureCookie(options?.isProduction),
    sameSite: "lax",
    path: GOOGLE_STATE_COOKIE_PATH,
    expires: new Date(0),
    maxAge: 0,
  };
}

export function serializeCookie(
  name: string,
  value: string,
  options: AuthCookieOptions,
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${options.path}`];

  if (options.maxAge !== undefined) {
    parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  }

  if (options.expires) {
    parts.push(`Expires=${options.expires.toUTCString()}`);
  }

  if (options.httpOnly) {
    parts.push("HttpOnly");
  }

  if (options.secure) {
    parts.push("Secure");
  }

  parts.push("SameSite=Lax");

  return parts.join("; ");
}

// Hash both values before timingSafeEqual so differing lengths do not leak timing or throw.
export function constantTimeEqual(a: string, b: string): boolean {
  if (!a || !b) {
    return false;
  }
  const digestA = createHash("sha256").update(a, "utf8").digest();
  const digestB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(digestA, digestB);
}
