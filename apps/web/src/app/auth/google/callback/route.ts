import { type NextRequest, NextResponse } from "next/server";
import { ApiError, apiRequest } from "@/lib/api";
import { GoogleCallbackInSchema, SessionOutSchema } from "@/schema/auth";
import {
  buildClearGoogleStateCookieOptions,
  buildSessionCookieOptions,
  constantTimeEqual,
  GOOGLE_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth-cookies";
import type { GoogleCallbackErrorCode } from "@/lib/auth-errors";
import {
  buildApiForwardHeaders,
  extractClientIp,
} from "@/server/trpc/context";

// A relative Location keeps the redirect on this site without trusting the Host header.
function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path } });
}

function redirectToLoginError(code: GoogleCallbackErrorCode): NextResponse {
  const response = redirectTo(`/login?error=${code}`);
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
      providerError === "access_denied" ? "cancelled" : "google_failed",
    );
  }

  const parsedCallback = GoogleCallbackInSchema.safeParse({
    code: searchParams.get("code") ?? "",
    state: searchParams.get("state") ?? "",
  });
  const cookieState =
    request.cookies.get(GOOGLE_STATE_COOKIE_NAME)?.value ?? "";

  if (
    !parsedCallback.success ||
    !constantTimeEqual(parsedCallback.data.state, cookieState)
  ) {
    return redirectToLoginError("invalid_state");
  }

  try {
    const { data } = await apiRequest(
      "/auth/google/callback",
      SessionOutSchema,
      {
        method: "POST",
        body: parsedCallback.data,
        headers: buildApiForwardHeaders({
          sessionId: null,
          clientIp: extractClientIp(request.headers),
        }),
        acceptStatuses: [200],
      },
    );

    const response = redirectTo("/");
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
    return redirectToLoginError(mapCallbackError(error));
  }
}
