import "server-only";
import { cookies, headers } from "next/headers";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";

export { SESSION_COOKIE_NAME };

function parseCookieHeader(
  cookieHeader: string | null,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separatorIndex = part.indexOf("=");
    if (separatorIndex === -1) continue;
    const key = part.slice(0, separatorIndex).trim();
    if (key !== name) continue;
    const rawValue = part.slice(separatorIndex + 1).trim();
    if (!rawValue) return null;
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }
  return null;
}

// The browser can write any X-Forwarded-For value; only the last entry, appended by the hosting proxy, is real.
export function extractClientIp(requestHeaders: Headers): string | null {
  const last = requestHeaders.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return last || null;
}

export function buildApiForwardHeaders(params: {
  sessionId: string | null;
  clientIp: string | null;
}): Record<string, string> {
  const forwarded: Record<string, string> = {};

  const session = params.sessionId?.trim();
  if (session) {
    forwarded.Authorization = `Bearer ${session}`;
  }

  const ip = params.clientIp?.trim();
  if (ip) {
    forwarded["X-Client-IP"] = ip;
  }

  return forwarded;
}

export type TRPCContext = {
  sessionId: string | null;
  clientIp: string | null;
  origin: string | null;
  apiHeaders: Record<string, string>;
  resHeaders: Headers;
};

export async function createTRPCContext(opts?: {
  headers?: Headers;
  resHeaders?: Headers;
  sessionId?: string | null;
  clientIp?: string | null;
  origin?: string | null;
}): Promise<TRPCContext> {
  let sessionId: string | null;
  let clientIp: string | null;
  let origin: string | null;

  if (opts) {
    sessionId =
      opts.sessionId !== undefined
        ? opts.sessionId
        : parseCookieHeader(
            opts.headers?.get("cookie") ?? null,
            SESSION_COOKIE_NAME,
          );
    clientIp =
      opts.clientIp !== undefined
        ? opts.clientIp
        : opts.headers
          ? extractClientIp(opts.headers)
          : null;
    origin =
      opts.origin !== undefined
        ? opts.origin
        : (opts.headers?.get("origin") ?? null);
  } else {
    const [requestHeaders, cookieStore] = await Promise.all([
      headers(),
      cookies(),
    ]);
    sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
    clientIp = extractClientIp(requestHeaders);
    origin = requestHeaders.get("origin");
  }

  return {
    sessionId,
    clientIp,
    origin,
    apiHeaders: buildApiForwardHeaders({ sessionId, clientIp }),
    resHeaders: opts?.resHeaders ?? new Headers(),
  };
}
