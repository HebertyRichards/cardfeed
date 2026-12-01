import "server-only";
import { cookies, headers } from "next/headers";

export const SESSION_COOKIE_NAME = "cardfeed_session";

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

export function extractClientIp(requestHeaders: Headers): string | null {
  const forwardedFor = requestHeaders.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = requestHeaders.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return null;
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
  apiHeaders: Record<string, string>;
};

export async function createTRPCContext(opts?: {
  headers?: Headers;
  sessionId?: string | null;
  clientIp?: string | null;
}): Promise<TRPCContext> {
  let sessionId: string | null;
  let clientIp: string | null;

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
  } else {
    const [requestHeaders, cookieStore] = await Promise.all([
      headers(),
      cookies(),
    ]);
    sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
    clientIp = extractClientIp(requestHeaders);
  }

  return {
    sessionId,
    clientIp,
    apiHeaders: buildApiForwardHeaders({ sessionId, clientIp }),
  };
}
