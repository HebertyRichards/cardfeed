import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { GET, POST } from "./route";

const SITE_URL = "https://cardfeed.example";
const ASSET_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("tRPC route handler Cache-Control", () => {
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

  it("sets Cache-Control: private, no-store on GET query responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          url: "https://storage.cardfeed.example/catalog/word.mp3?sig=1",
          expires_at: "2026-12-01T16:00:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const input = encodeURIComponent(
      JSON.stringify({ audio_asset_id: ASSET_ID }),
    );
    const res = await GET(
      new Request(`${SITE_URL}/api/trpc/audio.url?input=${input}`, {
        method: "GET",
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
        },
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("sets Cache-Control: private, no-store on unauthenticated GET errors", async () => {
    const input = encodeURIComponent(
      JSON.stringify({ audio_asset_id: ASSET_ID }),
    );
    const res = await GET(
      new Request(`${SITE_URL}/api/trpc/audio.url?input=${input}`, {
        method: "GET",
      }),
    );

    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("sets Cache-Control: private, no-store on POST CSRF rejections", async () => {
    const res = await POST(
      new Request(`${SITE_URL}/api/trpc/auth.logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "https://evil.example",
        },
        body: JSON.stringify({}),
      }),
    );

    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });
});
