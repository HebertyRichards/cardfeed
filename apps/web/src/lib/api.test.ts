import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, apiRequest, getHealthReady } from "./api";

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
      new Response(JSON.stringify({ status: "ok", checks: { database: "bad" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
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
      apiRequest("/health/ready", z.object({ status: z.string() }), { timeoutMs: 10 }),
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
});
