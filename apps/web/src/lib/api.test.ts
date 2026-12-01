import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  ApiError,
  apiRequest,
  apiRequestVoid,
  getHealthReady,
} from "./api";

describe("api client", () => {
  const originalApiUrl = process.env.API_URL;

  beforeEach(() => {
    process.env.API_URL = "http://127.0.0.1:8000";
  });

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
    vi.restoreAllMocks();
  });

  it("validates a healthy /health/ready response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "ok",
          checks: { database: "ok", redis: "ok" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await getHealthReady();
    expect(result).toEqual({
      state: "ready",
      data: { status: "ok", checks: { database: "ok", redis: "ok" } },
    });
  });

  it("handles a 503 degraded /health/ready response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "unavailable",
          checks: { database: "ok", redis: "fail" },
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await getHealthReady();
    expect(result).toEqual({
      state: "degraded",
      data: { status: "unavailable", checks: { database: "ok", redis: "fail" } },
    });
  });

  it("rejects payloads that fail Zod validation", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ status: "ok", checks: { database: "bad" } }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await getHealthReady();
    expect(result).toEqual({ state: "unreachable", reason: "invalid_response" });
  });

  it("reports missing_config when API_URL is absent", async () => {
    delete process.env.API_URL;
    const result = await getHealthReady();
    expect(result).toEqual({ state: "unreachable", reason: "missing_config" });
  });

  it("reports timeout when request exceeds timeoutMs", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const abortError = new Error("Aborted");
            abortError.name = "AbortError";
            reject(abortError);
          });
        }),
    );

    await expect(
      apiRequest("/health/ready", z.object({ status: z.string() }), {
        timeoutMs: 10,
      }),
    ).rejects.toMatchObject({
      name: "ApiError",
      code: "timeout",
    } satisfies Partial<ApiError>);
  });

  it("forwards custom headers to FastAPI", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "ok",
          checks: { database: "ok", redis: "ok" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await getHealthReady({
      headers: {
        Authorization: "Bearer test-session-id",
        "X-Client-IP": "203.0.113.42",
      },
    });

    expect(fetchSpy).toHaveBeenCalledOnce();
    const [, init] = fetchSpy.mock.calls[0]!;
    expect(init?.headers).toMatchObject({
      Accept: "application/json",
      Authorization: "Bearer test-session-id",
      "X-Client-IP": "203.0.113.42",
    });
  });

  it("parses FastAPI error envelope and keeps only the error code, never message or request_id", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "INVALID_CREDENTIALS",
            type: "authentication",
            message: "Internal FastAPI message that must not leak",
            request_id: "req-secret-999",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    let caught: unknown;
    try {
      await apiRequest("/auth/login", z.object({ ok: z.boolean() }), {
        method: "POST",
        body: { email: "a@b.com", password: "secretpassword" },
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    const apiErr = caught as ApiError;
    expect(apiErr.code).toBe("http_error");
    expect(apiErr.status).toBe(401);
    expect(apiErr.apiCode).toBe("INVALID_CREDENTIALS");
    expect(apiErr.message).not.toContain("Internal FastAPI message");
    expect(apiErr.message).not.toContain("req-secret-999");
  });

  it("treats unknown or malformed error envelopes as generic http_error without apiCode", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "UNKNOWN_FUTURE_CODE",
            type: "internal",
            message: "boom",
            request_id: "req-1",
          },
        }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      apiRequest("/auth/me", z.object({ email: z.string() })),
    ).rejects.toMatchObject({
      name: "ApiError",
      code: "http_error",
      status: 500,
      apiCode: undefined,
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("<html>502 Bad Gateway</html>", { status: 502 }),
    );

    await expect(
      apiRequest("/auth/me", z.object({ email: z.string() })),
    ).rejects.toMatchObject({
      name: "ApiError",
      code: "http_error",
      status: 502,
      apiCode: undefined,
    });
  });

  it("accepts 204/202 empty responses in apiRequestVoid and parses errors when rejected", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(null, { status: 204 }),
    );

    const okResult = await apiRequestVoid("/auth/logout", {
      method: "POST",
      acceptStatuses: [204],
    });
    expect(okResult).toEqual({ status: 204 });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "INVALID_TOKEN",
            type: "validation",
            message: "This link is invalid or has expired",
            request_id: "req-2",
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      apiRequestVoid("/auth/email/verify", {
        method: "POST",
        body: { token: "bad" },
        acceptStatuses: [204],
      }),
    ).rejects.toMatchObject({
      name: "ApiError",
      code: "http_error",
      status: 400,
      apiCode: "INVALID_TOKEN",
    });
  });
});
