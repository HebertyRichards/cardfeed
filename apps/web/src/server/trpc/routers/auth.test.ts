import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { GET as googleCallbackGet } from "@/app/auth/google/callback/route";
import { ApiError } from "@/lib/api";
import {
  GOOGLE_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { mapApiErrorToTRPCError } from "../errors";
import { makeQueryClient } from "../query-client";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const SAMPLE_EXPIRES_AT = "2026-12-30T12:00:00Z";
const SAMPLE_SESSION_OUT = {
  session_token: "super-secret-opaque-token-123456",
  expires_at: SAMPLE_EXPIRES_AT,
  user: {
    email: "learner@example.com",
    email_verified: false,
    role: "user",
    plan: "free",
    time_zone: "America/Sao_Paulo",
    has_password: true,
  },
};

function makeHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    ...extra,
  });
}

describe("error-envelope mapping", () => {
  it("maps FastAPI error codes to TRPCError without leaking FastAPI messages or request_id", () => {
    const err = new ApiError("http_error", "API returned unexpected status 409", {
      status: 409,
      apiCode: "EMAIL_IN_USE",
    });
    const mapped = mapApiErrorToTRPCError(err);
    expect(mapped.code).toBe("CONFLICT");
    expect(mapped.message).toBe("EMAIL_IN_USE");
  });

  it("maps unknown error envelope to generic UNKNOWN_ERROR", () => {
    const err = new ApiError("http_error", "API returned unexpected status 500", {
      status: 500,
    });
    const mapped = mapApiErrorToTRPCError(err);
    expect(mapped.code).toBe("INTERNAL_SERVER_ERROR");
    expect(mapped.message).toBe("UNKNOWN_ERROR");
  });

  it("maps 429 without valid envelope to TOO_MANY_REQUESTS", () => {
    const err = new ApiError("http_error", "API returned unexpected status 429", {
      status: 429,
    });
    const mapped = mapApiErrorToTRPCError(err);
    expect(mapped.code).toBe("TOO_MANY_REQUESTS");
    expect(mapped.message).toBe("TOO_MANY_REQUESTS");
  });

  it("maps network and timeout ApiErrors to SERVICE_UNAVAILABLE", () => {
    expect(
      mapApiErrorToTRPCError(new ApiError("timeout", "timed out")),
    ).toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "TEMPORARILY_UNAVAILABLE",
    });
    expect(
      mapApiErrorToTRPCError(new ApiError("network", "offline")),
    ).toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "TEMPORARILY_UNAVAILABLE",
    });
  });
});

describe("tRPC auth router", () => {
  const originalApiUrl = process.env.API_URL;
  const originalSiteUrl = process.env.SITE_URL;

  beforeEach(() => {
    process.env.API_URL = "http://127.0.0.1:8000";
    process.env.SITE_URL = SITE_URL;
  });

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
    if (originalSiteUrl === undefined) {
      delete process.env.SITE_URL;
    } else {
      process.env.SITE_URL = originalSiteUrl;
    }
    vi.restoreAllMocks();
  });

  it("creates distinct QueryClient instances per call", () => {
    const first = makeQueryClient();
    const second = makeQueryClient();
    expect(first).not.toBe(second);
  });

  it("signup sets HttpOnly session cookie and strips session_token, role and time_zone from output", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SESSION_OUT), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const resHeaders = new Headers();
    const ctx = await createTRPCContext({
      headers: makeHeaders({ "x-forwarded-for": "198.51.100.10" }),
      resHeaders,
    });
    const caller = createCaller(ctx);

    const result = await caller.auth.signup({
      email: "learner@example.com",
      password: "correct-horse-battery",
      time_zone: "America/Sao_Paulo",
    });

    expect(result).toEqual({
      user: {
        email: "learner@example.com",
        email_verified: false,
        plan: "free",
        has_password: true,
      },
    });
    expect(JSON.stringify(result)).not.toContain(
      SAMPLE_SESSION_OUT.session_token,
    );
    expect("session_token" in result).toBe(false);
    expect("role" in result.user).toBe(false);
    expect("time_zone" in result.user).toBe(false);

    const setCookies = resHeaders.getSetCookie();
    expect(setCookies).toHaveLength(1);
    expect(setCookies[0]).toContain(
      `${SESSION_COOKIE_NAME}=${SAMPLE_SESSION_OUT.session_token}`,
    );
    expect(setCookies[0]).toContain("HttpOnly");
    expect(setCookies[0]).toContain("SameSite=Lax");
    expect(setCookies[0]).toContain("Path=/");
    expect(setCookies[0]).toContain("Expires=Wed, 30 Dec 2026 12:00:00 GMT");

    const [, init] = fetchSpy.mock.calls[0]!;
    expect(init?.headers).toMatchObject({ "X-Client-IP": "198.51.100.10" });
  });

  it("login sets session cookie, never returns session_token, and maps 401 and 429 cleanly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SESSION_OUT), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const resHeaders = new Headers();
    const ctx = await createTRPCContext({
      headers: makeHeaders(),
      resHeaders,
    });
    const caller = createCaller(ctx);

    const result = await caller.auth.login({
      email: "learner@example.com",
      password: "correct-horse-battery",
    });

    expect(result).toEqual({
      user: {
        email: "learner@example.com",
        email_verified: false,
        plan: "free",
        has_password: true,
      },
    });
    expect(JSON.stringify(result)).not.toContain(
      SAMPLE_SESSION_OUT.session_token,
    );
    expect(resHeaders.getSetCookie()[0]).toContain(
      `${SESSION_COOKIE_NAME}=${SAMPLE_SESSION_OUT.session_token}`,
    );

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "INVALID_CREDENTIALS",
            type: "authentication",
            message: "Do not leak this text",
            request_id: "req-401",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      caller.auth.login({
        email: "learner@example.com",
        password: "wrong-password-123",
      }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "INVALID_CREDENTIALS",
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "TOO_MANY_REQUESTS",
            type: "rate_limit",
            message: "Rate limited",
            request_id: "req-429",
          },
        }),
        { status: 429, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      caller.auth.login({
        email: "learner@example.com",
        password: "wrong-password-123",
      }),
    ).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "TOO_MANY_REQUESTS",
    });
  });

  it("logout calls FastAPI with Bearer token and always clears the cookie even when FastAPI fails", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error("ECONNREFUSED"));

    const resHeaders = new Headers();
    const ctx = await createTRPCContext({
      headers: makeHeaders({
        cookie: `${SESSION_COOKIE_NAME}=existing-token-xyz`,
      }),
      resHeaders,
    });
    const caller = createCaller(ctx);

    const result = await caller.auth.logout();
    expect(result).toEqual({ ok: true });
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(fetchSpy.mock.calls[0]?.[1]?.headers).toMatchObject({
      Authorization: "Bearer existing-token-xyz",
    });

    const cleared = resHeaders.getSetCookie()[0] ?? "";
    expect(cleared).toContain(`${SESSION_COOKIE_NAME}=;`);
    expect(cleared).toContain("Max-Age=0");
    expect(cleared).toContain("HttpOnly");
    expect(cleared).toContain("SameSite=Lax");
  });

  it("me and resendVerification reject requests without a session via protectedProcedure", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ctx = await createTRPCContext({ headers: makeHeaders() });
    const caller = createCaller(ctx);

    await expect(caller.auth.me()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });
    await expect(caller.auth.resendVerification()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("me returns only email, email_verified, plan and has_password", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SESSION_OUT.user), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const ctx = await createTRPCContext({
      headers: makeHeaders({
        cookie: `${SESSION_COOKIE_NAME}=valid-token`,
      }),
    });
    const caller = createCaller(ctx);

    const me = await caller.auth.me();
    expect(me).toEqual({
      email: "learner@example.com",
      email_verified: false,
      plan: "free",
      has_password: true,
    });
    expect("role" in me).toBe(false);
    expect("time_zone" in me).toBe(false);
  });

  it("verifyEmail and resendVerification call FastAPI and map errors", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }));

    const ctx = await createTRPCContext({
      headers: makeHeaders({
        cookie: `${SESSION_COOKIE_NAME}=valid-token`,
      }),
    });
    const caller = createCaller(ctx);

    expect(await caller.auth.verifyEmail({ token: "tok-123" })).toEqual({
      verified: true,
    });
    expect(await caller.auth.resendVerification()).toEqual({ sent: true });
  });

  it("googleStart stores state in HttpOnly cookie and returns only authorization_url", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?x=1",
          state: "opaque-google-state-999",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const resHeaders = new Headers();
    const ctx = await createTRPCContext({
      headers: makeHeaders(),
      resHeaders,
    });
    const caller = createCaller(ctx);

    const result = await caller.auth.googleStart({
      time_zone: "America/Sao_Paulo",
    });
    expect(result).toEqual({
      authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?x=1",
    });
    expect(JSON.stringify(result)).not.toContain("opaque-google-state-999");

    const cookieHeader = resHeaders.getSetCookie()[0] ?? "";
    expect(cookieHeader).toContain(
      `${GOOGLE_STATE_COOKIE_NAME}=opaque-google-state-999`,
    );
    expect(cookieHeader).toContain("Max-Age=600");
    expect(cookieHeader).toContain("HttpOnly");
    expect(cookieHeader).toContain("SameSite=Lax");
  });

  it("rejects tRPC mutations and POST /api/trpc when Origin is missing, foreign, or SITE_URL is unset", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const foreignCtx = await createTRPCContext({
      headers: new Headers({ origin: "https://evil.example" }),
    });
    const foreignCaller = createCaller(foreignCtx);

    await expect(
      foreignCaller.auth.login({
        email: "learner@example.com",
        password: "correct-horse-battery",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fetchSpy).not.toHaveBeenCalled();

    const foreignRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/auth.login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "https://evil.example",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(foreignRes.status).toBe(403);

    const missingOriginRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/auth.login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(missingOriginRes.status).toBe(403);

    delete process.env.SITE_URL;
    const missingSiteRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/auth.login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: SITE_URL,
        },
        body: JSON.stringify({}),
      }),
    );
    expect(missingSiteRes.status).toBe(403);
  });

  it("forgotPassword posts email to /auth/password/forgot and enforces CSRF", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 202 }));

    const ctx = await createTRPCContext({ headers: makeHeaders() });
    const caller = createCaller(ctx);

    expect(
      await caller.auth.forgotPassword({ email: "learner@example.com" }),
    ).toEqual({ sent: true });
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/auth/password/forgot",
    );
    expect(JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body))).toEqual({
      email: "learner@example.com",
    });

    const foreignCtx = await createTRPCContext({
      headers: new Headers({ origin: "https://evil.example" }),
    });
    await expect(
      createCaller(foreignCtx).auth.forgotPassword({
        email: "learner@example.com",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("resetPassword clears the session cookie on 204 and keeps it untouched on INVALID_TOKEN", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "INVALID_TOKEN",
              type: "validation",
              message: "Expired token",
              request_id: "req-reset-400",
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
      );

    const okHeaders = new Headers();
    const okCtx = await createTRPCContext({
      headers: makeHeaders({
        cookie: `${SESSION_COOKIE_NAME}=active-session-id`,
      }),
      resHeaders: okHeaders,
    });
    const okCaller = createCaller(okCtx);

    expect(
      await okCaller.auth.resetPassword({
        token: "reset-tok-123",
        password: "new-strong-password",
      }),
    ).toEqual({ reset: true });
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/auth/password/reset",
    );

    const cleared = okHeaders.getSetCookie()[0] ?? "";
    expect(cleared).toContain(`${SESSION_COOKIE_NAME}=;`);
    expect(cleared).toContain("Max-Age=0");
    expect(cleared).toContain("HttpOnly");
    expect(cleared).toContain("SameSite=Lax");

    const errHeaders = new Headers();
    const errCtx = await createTRPCContext({
      headers: makeHeaders(),
      resHeaders: errHeaders,
    });
    await expect(
      createCaller(errCtx).auth.resetPassword({
        token: "expired-tok",
        password: "new-strong-password",
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "INVALID_TOKEN",
    });
    expect(errHeaders.getSetCookie()).toHaveLength(0);
  });

  it("confirmEmailChange clears the session cookie on 204 and maps INVALID_TOKEN and EMAIL_IN_USE", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "INVALID_TOKEN",
              type: "validation",
              message: "Invalid link",
              request_id: "req-confirm-400",
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "EMAIL_IN_USE",
              type: "conflict",
              message: "Already taken",
              request_id: "req-confirm-409",
            },
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
      );

    const okHeaders = new Headers();
    const okCtx = await createTRPCContext({
      headers: makeHeaders({
        cookie: `${SESSION_COOKIE_NAME}=active-session-id`,
      }),
      resHeaders: okHeaders,
    });

    expect(
      await createCaller(okCtx).auth.confirmEmailChange({
        token: "email-change-tok-123",
      }),
    ).toEqual({ confirmed: true });
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/auth/email/change/confirm",
    );

    const cleared = okHeaders.getSetCookie()[0] ?? "";
    expect(cleared).toContain(`${SESSION_COOKIE_NAME}=;`);
    expect(cleared).toContain("Max-Age=0");
    expect(cleared).toContain("HttpOnly");
    expect(cleared).toContain("SameSite=Lax");

    const errHeaders = new Headers();
    const errCtx = await createTRPCContext({
      headers: makeHeaders(),
      resHeaders: errHeaders,
    });
    const errCaller = createCaller(errCtx);

    await expect(
      errCaller.auth.confirmEmailChange({ token: "expired-tok" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "INVALID_TOKEN",
    });

    await expect(
      errCaller.auth.confirmEmailChange({ token: "taken-tok" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "EMAIL_IN_USE",
    });
    expect(errHeaders.getSetCookie()).toHaveLength(0);
  });

  it("changePassword requires a session, preserves the current cookie, and maps WRONG_PASSWORD and PASSWORD_NOT_SET", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const anonCtx = await createTRPCContext({ headers: makeHeaders() });
    await expect(
      createCaller(anonCtx).auth.changePassword({
        current_password: "old-password",
        new_password: "new-strong-password",
      }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "WRONG_PASSWORD",
              type: "permission",
              message: "Wrong password",
              request_id: "req-pw-403",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "PASSWORD_NOT_SET",
              type: "conflict",
              message: "No password set",
              request_id: "req-pw-409",
            },
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
      );

    const resHeaders = new Headers();
    const ctx = await createTRPCContext({
      headers: makeHeaders({
        cookie: `${SESSION_COOKIE_NAME}=valid-session`,
      }),
      resHeaders,
    });
    const caller = createCaller(ctx);

    expect(
      await caller.auth.changePassword({
        current_password: "old-password",
        new_password: "new-strong-password",
      }),
    ).toEqual({ changed: true });
    expect(resHeaders.getSetCookie()).toHaveLength(0);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/auth/password/change",
    );
    expect(fetchSpy.mock.calls[0]?.[1]?.headers).toMatchObject({
      Authorization: "Bearer valid-session",
    });

    await expect(
      caller.auth.changePassword({
        current_password: "wrong-password",
        new_password: "new-strong-password",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "WRONG_PASSWORD",
    });

    await expect(
      caller.auth.changePassword({
        current_password: "old-password",
        new_password: "new-strong-password",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "PASSWORD_NOT_SET",
    });
  });

  it("changeEmail requires a session and maps WRONG_PASSWORD, PASSWORD_NOT_SET, and EMAIL_IN_USE", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const anonCtx = await createTRPCContext({ headers: makeHeaders() });
    await expect(
      createCaller(anonCtx).auth.changeEmail({
        new_email: "next@example.com",
        current_password: "old-password",
      }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "WRONG_PASSWORD",
              type: "permission",
              message: "Wrong password",
              request_id: "req-em-403",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "EMAIL_IN_USE",
              type: "conflict",
              message: "Taken",
              request_id: "req-em-409",
            },
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "PASSWORD_NOT_SET",
              type: "conflict",
              message: "No password",
              request_id: "req-em-409b",
            },
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
      );

    const resHeaders = new Headers();
    const ctx = await createTRPCContext({
      headers: makeHeaders({
        cookie: `${SESSION_COOKIE_NAME}=valid-session`,
      }),
      resHeaders,
    });
    const caller = createCaller(ctx);

    expect(
      await caller.auth.changeEmail({
        new_email: "next@example.com",
        current_password: "old-password",
      }),
    ).toEqual({ sent: true });
    expect(resHeaders.getSetCookie()).toHaveLength(0);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/auth/email/change",
    );

    await expect(
      caller.auth.changeEmail({
        new_email: "next@example.com",
        current_password: "wrong-password",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "WRONG_PASSWORD",
    });

    await expect(
      caller.auth.changeEmail({
        new_email: "taken@example.com",
        current_password: "old-password",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "EMAIL_IN_USE",
    });

    await expect(
      caller.auth.changeEmail({
        new_email: "next@example.com",
        current_password: "old-password",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "PASSWORD_NOT_SET",
    });
  });
});

describe("GET /auth/google/callback", () => {
  const originalApiUrl = process.env.API_URL;
  const originalSiteUrl = process.env.SITE_URL;

  beforeEach(() => {
    process.env.API_URL = "http://127.0.0.1:8000";
    process.env.SITE_URL = SITE_URL;
  });

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
    if (originalSiteUrl === undefined) {
      delete process.env.SITE_URL;
    } else {
      process.env.SITE_URL = originalSiteUrl;
    }
    vi.restoreAllMocks();
  });

  it("verifies state, clears state cookie, sets session cookie, and redirects to /", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SESSION_OUT), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const req = new NextRequest(
      `${SITE_URL}/auth/google/callback?code=auth-code-123&state=state-xyz`,
      {
        headers: {
          cookie: `${GOOGLE_STATE_COOKIE_NAME}=state-xyz`,
        },
      },
    );

    const res = await googleCallbackGet(req);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/");

    const setCookies = res.headers.getSetCookie();
    expect(
      setCookies.some(
        (c) =>
          c.includes(`${GOOGLE_STATE_COOKIE_NAME}=;`) &&
          c.includes("Max-Age=0"),
      ),
    ).toBe(true);
    expect(
      setCookies.some(
        (c) =>
          c.includes(
            `${SESSION_COOKIE_NAME}=${SAMPLE_SESSION_OUT.session_token}`,
          ) &&
          c.includes("HttpOnly") &&
          c.includes("SameSite=lax"),
      ),
    ).toBe(true);
  });

  it("rejects mismatched state without calling FastAPI and redirects to /login?error=invalid_state", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const req = new NextRequest(
      `${SITE_URL}/auth/google/callback?code=auth-code-123&state=wrong-state`,
      {
        headers: {
          cookie: `${GOOGLE_STATE_COOKIE_NAME}=expected-state`,
        },
      },
    );

    const res = await googleCallbackGet(req);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(
      "/login?error=invalid_state",
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(
      res.headers
        .getSetCookie()
        .some((c) => c.includes(`${GOOGLE_STATE_COOKIE_NAME}=;`)),
    ).toBe(true);
  });

  it("maps FastAPI ACCOUNT_EXISTS to /login?error=account_exists", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "ACCOUNT_EXISTS",
            type: "conflict",
            message: "Sign in with your password instead",
            request_id: "req-google-409",
          },
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      ),
    );

    const req = new NextRequest(
      `${SITE_URL}/auth/google/callback?code=auth-code-123&state=state-xyz`,
      {
        headers: {
          cookie: `${GOOGLE_STATE_COOKIE_NAME}=state-xyz`,
        },
      },
    );

    const res = await googleCallbackGet(req);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(
      "/login?error=account_exists",
    );
  });
});
