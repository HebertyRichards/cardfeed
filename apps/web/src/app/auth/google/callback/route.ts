import { type NextRequest, NextResponse } from "next/server";
import { ApiError, apiRequest } from "@/lib/api";
import { SessionOutSchema } from "@/schema/auth";
import {
  buildClearGoogleStateCookieOptions,
  buildSessionCookieOptions,
  constantTimeEqual,
  GOOGLE_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth-cookies";
import type { GoogleCallbackErrorCode } from "@/lib/auth-errors";
import { getSiteUrl } from "@/lib/site-url";
import {
  buildApiForwardHeaders,
  extractClientIp,
} from "@/server/trpc/context";

function buildInternalRedirectUrl(request: NextRequest, path: string): URL {
  const base = getSiteUrl() ?? request.url;
  return new URL(path, base);
}

function redirectToLoginError(
  request: NextRequest,
  code: GoogleCallbackErrorCode,
): NextResponse {
  const response = NextResponse.redirect(
    buildInternalRedirectUrl(request, `/login?error=${code}`),
  );
  response.cookies.set(
    GOOGLE_STATE_COOKIE_NAME,
    "",
    buildClearGoogleStateCookieOptions(),
  );
  return response;
}

function mapCallbackError(error: unknown): GoogleCallbackErrorCode {
  if (error instanceof ApiError) {
    if (error.code === "http_error") {
      switch (error.apiCode) {
        case "INVALID_STATE":
          return "invalid_state";
        case "ACCOUNT_EXISTS":
          return "account_exists";
        case "TOO_MANY_REQUESTS":
          return "rate_limited";
        case "GOOGLE_LOGIN_DISABLED":
          return "google_disabled";
        case "GOOGLE_LOGIN_FAILED":
          return "google_failed";
        case "TEMPORARILY_UNAVAILABLE":
          return "unavailable";
        default:
          return error.status === 429 ? "rate_limited" : "google_failed";
      }
    }

    if (
      error.code === "timeout" ||
      error.code === "network" ||
      error.code === "missing_config"
    ) {
      return "unavailable";
    }
  }

  return "google_failed";
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const searchParams = request.nextUrl.searchParams;
  const providerError = searchParams.get("error");

  if (providerError) {
    return redirectToLoginError(
      request,
      providerError === "access_denied" ? "cancelled" : "google_failed",
    );
  }

  const code = searchParams.get("code")?.trim() ?? "";
  const state = searchParams.get("state")?.trim() ?? "";
  const cookieState =
    request.cookies.get(GOOGLE_STATE_COOKIE_NAME)?.value ?? "";

  if (
    !code ||
    !state ||
    code.length > 2048 ||
    state.length > 128 ||
    !constantTimeEqual(state, cookieState)
  ) {
    return redirectToLoginError(request, "invalid_state");
  }

  try {
    const { data } = await apiRequest(
      "/auth/google/callback",
      SessionOutSchema,
      {
        method: "POST",
        body: { code, state },
        headers: buildApiForwardHeaders({
          sessionId: null,
          clientIp: extractClientIp(request.headers),
        }),
        acceptStatuses: [200],
      },
    );

    const response = NextResponse.redirect(
      buildInternalRedirectUrl(request, "/"),
    );
    response.cookies.set(
      GOOGLE_STATE_COOKIE_NAME,
      "",
      buildClearGoogleStateCookieOptions(),
    );
    response.cookies.set(
      SESSION_COOKIE_NAME,
      data.session_token,
      buildSessionCookieOptions(new Date(data.expires_at)),
    );
    return response;
  } catch (error: unknown) {
    return redirectToLoginError(request, mapCallbackError(error));
  }
}
