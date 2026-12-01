import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const CARD_1 = "11111111-1111-4111-8111-111111111111";
const MSG_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MSG_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function makeAuthedHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
    ...extra,
  });
}

function makeApiErrorResponse(
  status: number,
  code: string,
  type: string,
): Response {
  return new Response(
    JSON.stringify({
      error: {
        code,
        type,
        message: "Internal FastAPI detail that must not leak",
        request_id: `req-${status}`,
      },
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("tRPC feed router", () => {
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

  it("rejects messages, sendMessage and usage without a session cookie", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ctx = await createTRPCContext({
      headers: new Headers({ origin: SITE_URL }),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.feed.messages({ card_id: CARD_1 }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    await expect(
      caller.feed.sendMessage({ card_id: CARD_1, text: "Explain this?" }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    await expect(caller.feed.usage()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("messages calls GET /feed/cards/{card_id}/messages and strips extra fields", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          messages: [
            {
              id: MSG_1,
              role: "learner",
              text: "When should I use this?",
              created_at: "2026-12-01T10:00:00Z",
              user_id: "strip-me",
            },
            {
              id: MSG_2,
              role: "tutor",
              text: "Use it when correcting a misconception.",
              created_at: "2026-12-01T10:00:02Z",
              provider: "strip-me",
            },
          ],
          debug: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders({ "x-forwarded-for": "198.51.100.7" }),
    });
    const caller = createCaller(ctx);

    const result = await caller.feed.messages({ card_id: CARD_1 });

    expect(result).toEqual({
      messages: [
        {
          id: MSG_1,
          role: "learner",
          text: "When should I use this?",
          created_at: "2026-12-01T10:00:00Z",
        },
        {
          id: MSG_2,
          role: "tutor",
          text: "Use it when correcting a misconception.",
          created_at: "2026-12-01T10:00:02Z",
        },
      ],
    });
    expect("debug" in result).toBe(false);
    expect("user_id" in result.messages[0]!).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`http://127.0.0.1:8000/feed/cards/${CARD_1}/messages`);
    expect(init?.method).toBe("GET");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
      "X-Client-IP": "198.51.100.7",
    });
  });

  it("sendMessage posts trimmed text to /feed/cards/{card_id}/messages and returns 201 exchange", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          question: {
            id: MSG_1,
            role: "learner",
            text: "Another example?",
            created_at: "2026-12-01T10:05:00Z",
          },
          reply: {
            id: MSG_2,
            role: "tutor",
            text: "Sure: Actually, I prefer tea.",
            created_at: "2026-12-01T10:05:01Z",
          },
          latency_ms: 420,
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    const result = await caller.feed.sendMessage({
      card_id: CARD_1,
      text: "  Another example?  ",
    });

    expect(result).toEqual({
      question: {
        id: MSG_1,
        role: "learner",
        text: "Another example?",
        created_at: "2026-12-01T10:05:00Z",
      },
      reply: {
        id: MSG_2,
        role: "tutor",
        text: "Sure: Actually, I prefer tea.",
        created_at: "2026-12-01T10:05:01Z",
      },
    });
    expect("latency_ms" in result).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`http://127.0.0.1:8000/feed/cards/${CARD_1}/messages`);
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ text: "Another example?" }));
  });

  it("maps every sendMessage error code without leaking FastAPI messages", async () => {
    const cases: Array<{
      status: number;
      apiCode: string;
      apiType: string;
      trpcCode: string;
    }> = [
      {
        status: 403,
        apiCode: "EMAIL_NOT_VERIFIED",
        apiType: "permission",
        trpcCode: "FORBIDDEN",
      },
      {
        status: 404,
        apiCode: "NOT_FOUND",
        apiType: "not_found",
        trpcCode: "NOT_FOUND",
      },
      {
        status: 422,
        apiCode: "PROMPT_REJECTED",
        apiType: "validation",
        trpcCode: "UNPROCESSABLE_CONTENT",
      },
      {
        status: 429,
        apiCode: "AI_LIMIT_REACHED",
        apiType: "rate_limit",
        trpcCode: "TOO_MANY_REQUESTS",
      },
      {
        status: 503,
        apiCode: "AI_UNAVAILABLE",
        apiType: "unavailable",
        trpcCode: "SERVICE_UNAVAILABLE",
      },
    ];

    const fetchSpy = vi.spyOn(globalThis, "fetch");
    for (const c of cases) {
      fetchSpy.mockResolvedValueOnce(
        makeApiErrorResponse(c.status, c.apiCode, c.apiType),
      );
    }

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    for (const c of cases) {
      await expect(
        caller.feed.sendMessage({ card_id: CARD_1, text: "Hello tutor" }),
      ).rejects.toMatchObject({
        code: c.trpcCode,
        message: c.apiCode,
      });
    }
  });

  it("usage calls GET /feed/usage and strips extra fields", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          chat: {
            used: 4,
            limit: 20,
            resets_at: "2026-12-02T03:00:00Z",
          },
          words: {
            used: 1,
            limit: 3,
            resets_at: "2026-12-02T03:00:00Z",
          },
          plan_debug: "free",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    const result = await caller.feed.usage();

    expect(result).toEqual({
      chat: {
        used: 4,
        limit: 20,
        resets_at: "2026-12-02T03:00:00Z",
      },
      words: {
        used: 1,
        limit: 3,
        resets_at: "2026-12-02T03:00:00Z",
      },
    });
    expect("plan_debug" in result).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("http://127.0.0.1:8000/feed/usage");
    expect(init?.method).toBe("GET");
  });

  it("rejects invalid card_id before calling FastAPI and enforces CSRF on sendMessage", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.feed.messages({ card_id: "../admin" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    await expect(
      caller.feed.sendMessage({ card_id: "../admin", text: "Hi" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    const foreignCtx = await createTRPCContext({
      headers: new Headers({
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
      }),
    });
    const foreignCaller = createCaller(foreignCtx);

    await expect(
      foreignCaller.feed.sendMessage({ card_id: CARD_1, text: "Hi" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    const missingOriginRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/feed.sendMessage`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
        },
        body: JSON.stringify({ card_id: CARD_1, text: "Hi" }),
      }),
    );
    expect(missingOriginRes.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
