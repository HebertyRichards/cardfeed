import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";

function makeAuthedHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
    ...extra,
  });
}

describe("tRPC quota router", () => {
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

  it("rejects quota.audio without a session cookie", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ctx = await createTRPCContext({
      headers: new Headers({ origin: SITE_URL }),
    });
    const caller = createCaller(ctx);

    await expect(caller.quota.audio()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("calls GET /quota/audio with auth headers and strips extra fields", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          period: "day",
          used: 2,
          limit: 10,
          resets_at: "2026-12-02T03:00:00Z",
          promo_credits: 4,
          promo_expires_at: "2026-12-15T00:00:00Z",
          internal_flag: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders({ "x-forwarded-for": "198.51.100.12" }),
    });
    const caller = createCaller(ctx);

    const result = await caller.quota.audio();

    expect(result).toEqual({
      period: "day",
      used: 2,
      limit: 10,
      resets_at: "2026-12-02T03:00:00Z",
      promo_credits: 4,
      promo_expires_at: "2026-12-15T00:00:00Z",
    });
    expect("internal_flag" in result).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("http://127.0.0.1:8000/quota/audio");
    expect(init?.method).toBe("GET");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
      "X-Client-IP": "198.51.100.12",
    });
  });
});
