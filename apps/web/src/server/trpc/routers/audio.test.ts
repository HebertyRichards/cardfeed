import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const MESSAGE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ASSET_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function makeAuthedHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
    ...extra,
  });
}

function makeErrorResponse(status: number, code: string, type: string) {
  return new Response(
    JSON.stringify({
      error: {
        code,
        type,
        message: "Internal API message that must not leak",
        request_id: `req-${status}`,
      },
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("tRPC audio router", () => {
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

  it("rejects calls without session cookie and enforces CSRF on mutations", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const anonCtx = await createTRPCContext({
      headers: new Headers({ origin: SITE_URL }),
    });
    const anonCaller = createCaller(anonCtx);

    await expect(
      anonCaller.audio.tutorReply({ message_id: MESSAGE_ID }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    await expect(
      anonCaller.audio.fillCatalog({ language: "en-US", level: "A1" }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    const foreignCtx = await createTRPCContext({
      headers: new Headers({
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
      }),
    });
    const foreignCaller = createCaller(foreignCtx);

    await expect(
      foreignCaller.audio.tutorReply({ message_id: MESSAGE_ID }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    const missingOriginRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/audio.fillCatalog`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
        },
        body: JSON.stringify({ language: "en-US", level: "A1" }),
      }),
    );
    expect(missingOriginRes.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("calls POST /audio/tutor/{message_id} and strips extra fields", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          audio_asset_id: ASSET_ID,
          url: "http://127.0.0.1:8333/cardfeed/tutor/reply.mp3?sig=1",
          expires_at: "2026-12-01T16:00:00Z",
          bucket: "strip-me",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders({ "x-forwarded-for": "198.51.100.8" }),
    });
    const caller = createCaller(ctx);

    const result = await caller.audio.tutorReply({ message_id: MESSAGE_ID });

    expect(result).toEqual({
      audio_asset_id: ASSET_ID,
      url: "http://127.0.0.1:8333/cardfeed/tutor/reply.mp3?sig=1",
      expires_at: "2026-12-01T16:00:00Z",
    });
    expect("bucket" in result).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`http://127.0.0.1:8000/audio/tutor/${MESSAGE_ID}`);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
      "X-Client-IP": "198.51.100.8",
    });
  });

  it("maps tutorReply errors including AUDIO_QUOTA_REACHED and AUDIO_DISABLED", async () => {
    const cases: Array<{
      status: number;
      apiCode: string;
      apiType: string;
      trpcCode: string;
    }> = [
      {
        status: 429,
        apiCode: "AUDIO_QUOTA_REACHED",
        apiType: "rate_limit",
        trpcCode: "TOO_MANY_REQUESTS",
      },
      {
        status: 503,
        apiCode: "AUDIO_DISABLED",
        apiType: "unavailable",
        trpcCode: "SERVICE_UNAVAILABLE",
      },
      {
        status: 503,
        apiCode: "AI_UNAVAILABLE",
        apiType: "unavailable",
        trpcCode: "SERVICE_UNAVAILABLE",
      },
      {
        status: 503,
        apiCode: "STORAGE_UNAVAILABLE",
        apiType: "unavailable",
        trpcCode: "SERVICE_UNAVAILABLE",
      },
      {
        status: 403,
        apiCode: "EMAIL_NOT_VERIFIED",
        apiType: "permission",
        trpcCode: "FORBIDDEN",
      },
      {
        status: 403,
        apiCode: "ACCOUNT_PAUSED",
        apiType: "permission",
        trpcCode: "FORBIDDEN",
      },
    ];

    const fetchSpy = vi.spyOn(globalThis, "fetch");
    for (const c of cases) {
      fetchSpy.mockResolvedValueOnce(
        makeErrorResponse(c.status, c.apiCode, c.apiType),
      );
    }

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    for (const c of cases) {
      await expect(
        caller.audio.tutorReply({ message_id: MESSAGE_ID }),
      ).rejects.toMatchObject({
        code: c.trpcCode,
        message: c.apiCode,
      });
    }
  });

  it("calls POST /audio/catalog/{language}/{level}/fill and maps 409 CONFLICT", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ filled: 10, remaining: 4, extra: "strip" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(makeErrorResponse(409, "CONFLICT", "conflict"));

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    const out = await caller.audio.fillCatalog({
      language: "en-US",
      level: "A2",
    });
    expect(out).toEqual({ filled: 10, remaining: 4 });
    expect("extra" in out).toBe(false);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/audio/catalog/en-US/A2/fill",
    );

    await expect(
      caller.audio.fillCatalog({ language: "en-US", level: "A2" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "CONFLICT",
    });
  });

  it("calls GET /audio/{audio_asset_id}, returns only url, and maps errors", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            url: "https://storage.cardfeed.example/catalog/word.mp3?sig=1",
            expires_at: "2026-12-01T16:00:00Z",
            bucket: "strip-me",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        makeErrorResponse(503, "STORAGE_UNAVAILABLE", "unavailable"),
      )
      .mockResolvedValueOnce(makeErrorResponse(404, "NOT_FOUND", "not_found"))
      .mockResolvedValueOnce(
        makeErrorResponse(403, "ACCOUNT_PAUSED", "permission"),
      );

    const anonCtx = await createTRPCContext({
      headers: new Headers({ origin: SITE_URL }),
    });
    await expect(
      createCaller(anonCtx).audio.url({ audio_asset_id: ASSET_ID }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders({ "x-forwarded-for": "198.51.100.9" }),
    });
    const caller = createCaller(ctx);

    const out = await caller.audio.url({ audio_asset_id: ASSET_ID });
    expect(out).toEqual({
      url: "https://storage.cardfeed.example/catalog/word.mp3?sig=1",
    });
    expect("expires_at" in out).toBe(false);
    expect("bucket" in out).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`http://127.0.0.1:8000/audio/${ASSET_ID}`);
    expect(init?.method).toBe("GET");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
      "X-Client-IP": "198.51.100.9",
    });

    await expect(
      caller.audio.url({ audio_asset_id: ASSET_ID }),
    ).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "STORAGE_UNAVAILABLE",
    });

    await expect(
      caller.audio.url({ audio_asset_id: ASSET_ID }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "NOT_FOUND",
    });

    await expect(
      caller.audio.url({ audio_asset_id: ASSET_ID }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "ACCOUNT_PAUSED",
    });
  });

  it("rejects invalid path parameters before calling FastAPI", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    await expect(
      caller.audio.url({ audio_asset_id: "../admin" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      caller.audio.tutorReply({ message_id: "../admin" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      caller.audio.fillCatalog({ language: "../bad", level: "A1" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
