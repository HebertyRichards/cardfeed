import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTRPCContext, SESSION_COOKIE_NAME } from "../context";
import { createCaller } from "../root";

describe("tRPC health.ready procedure", () => {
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

  it("strips extra fields from FastAPI via Zod output schema", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "ok",
          version: "1.2.3",
          internal_host: "api.railway.internal",
          checks: {
            database: "ok",
            redis: "ok",
            secret_check: "should-not-leak",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({ headers: new Headers() });
    const caller = createCaller(ctx);
    const result = await caller.health.ready();

    expect(result).toEqual({
      state: "ready",
      checks: {
        database: "ok",
        redis: "ok",
      },
    });
    expect("status" in result).toBe(false);
    expect("version" in result).toBe(false);
    expect("internal_host" in result).toBe(false);
    if (result.state !== "unreachable") {
      expect("secret_check" in result.checks).toBe(false);
    }
  });

  it("forwards Authorization from the session cookie and the proxy-appended client IP", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "unavailable",
          checks: { database: "ok", redis: "fail" },
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      ),
    );

    const requestHeaders = new Headers({
      cookie: `${SESSION_COOKIE_NAME}=opaque-token-123; other=value`,
      "x-forwarded-for": "6.6.6.6, 198.51.100.7",
    });

    const ctx = await createTRPCContext({ headers: requestHeaders });
    const caller = createCaller(ctx);
    const result = await caller.health.ready();

    expect(result).toEqual({
      state: "degraded",
      checks: { database: "ok", redis: "fail" },
    });

    const [, init] = fetchSpy.mock.calls[0]!;
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer opaque-token-123",
      "X-Client-IP": "198.51.100.7",
    });
  });

  it("omits Authorization without a cookie and ignores X-Real-IP sent by the client", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "ok",
          checks: { database: "ok", redis: "ok" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const requestHeaders = new Headers({
      "x-real-ip": "6.6.6.6",
    });

    const ctx = await createTRPCContext({ headers: requestHeaders });
    const caller = createCaller(ctx);
    await caller.health.ready();

    const [, init] = fetchSpy.mock.calls[0]!;
    const forwardedHeaders = init?.headers as Record<string, string>;
    expect(forwardedHeaders.Authorization).toBeUndefined();
    expect(forwardedHeaders["X-Client-IP"]).toBeUndefined();
  });

  it("returns unreachable when API_URL is missing", async () => {
    delete process.env.API_URL;
    const ctx = await createTRPCContext({ headers: new Headers() });
    const caller = createCaller(ctx);
    const result = await caller.health.ready();

    expect(result).toEqual({
      state: "unreachable",
      reason: "missing_config",
    });
  });
});
