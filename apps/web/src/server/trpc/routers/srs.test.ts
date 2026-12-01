import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const CARD_1 = "11111111-1111-4111-8111-111111111111";
const CARD_2 = "22222222-2222-4222-8222-222222222222";

const SAMPLE_TODAY = {
  date: "2026-12-01",
  level: "A1",
  new_limit: 5,
  released_today: 2,
  new: [
    {
      card_id: CARD_1,
      level: "A1",
      front: "morning",
      back: "manhã",
      example: "Good morning, Ana!",
      example_back: "Bom dia, Ana!",
      usage_note: "Usado como cumprimento antes do meio-dia.",
      internal_note: "strip-me",
    },
  ],
  reviews: [
    {
      card_id: CARD_2,
      level: "A1",
      front: "help",
      back: "ajuda",
      example: "Thank you for your help.",
      example_back: "Obrigado pela sua ajuda.",
      usage_note: null,
    },
  ],
  reviews_total: 1,
  debug_extra: "strip-me",
};

function makeAuthedHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
    ...extra,
  });
}

describe("tRPC srs router", () => {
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

  it("rejects today and review without a session cookie", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ctx = await createTRPCContext({
      headers: new Headers({ origin: SITE_URL }),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.srs.today({ language: "en-US" }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    await expect(
      caller.srs.review({ card_id: CARD_1, grade: "good" }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("today calls GET /srs/en-US/today with Bearer token and strips extra fields", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_TODAY), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders({ "x-forwarded-for": "198.51.100.42" }),
    });
    const caller = createCaller(ctx);

    const result = await caller.srs.today({ language: "en-US" });

    expect(result).toEqual({
      date: "2026-12-01",
      level: "A1",
      new_limit: 5,
      released_today: 2,
      new: [
        {
          card_id: CARD_1,
          level: "A1",
          front: "morning",
          back: "manhã",
          example: "Good morning, Ana!",
          example_back: "Bom dia, Ana!",
          usage_note: "Usado como cumprimento antes do meio-dia.",
        },
      ],
      reviews: [
        {
          card_id: CARD_2,
          level: "A1",
          front: "help",
          back: "ajuda",
          example: "Thank you for your help.",
          example_back: "Obrigado pela sua ajuda.",
          usage_note: null,
        },
      ],
      reviews_total: 1,
    });
    expect("debug_extra" in result).toBe(false);
    expect("internal_note" in result.new[0]!).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("http://127.0.0.1:8000/srs/en-US/today");
    expect(init?.method).toBe("GET");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
      "X-Client-IP": "198.51.100.42",
    });
  });

  it("review posts only grade to /srs/cards/{card_id}/review and returns card_id + due_at", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          card_id: CARD_2,
          due_at: "2026-12-02T03:00:00Z",
          ease: 2.5,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    const result = await caller.srs.review({
      card_id: CARD_2,
      grade: "good",
    });

    expect(result).toEqual({
      card_id: CARD_2,
      due_at: "2026-12-02T03:00:00Z",
    });
    expect("ease" in result).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`http://127.0.0.1:8000/srs/cards/${CARD_2}/review`);
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ grade: "good" }));
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
    });
  });

  it("maps 409 CARD_NOT_DUE and 404 NOT_FOUND without leaking FastAPI messages", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "CARD_NOT_DUE",
              type: "conflict",
              message: "Internal FastAPI text",
              request_id: "req-409",
            },
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "NOT_FOUND",
              type: "not_found",
              message: "Card missing in DB",
              request_id: "req-404",
            },
          }),
          { status: 404, headers: { "Content-Type": "application/json" } },
        ),
      );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.srs.review({ card_id: CARD_2, grade: "good" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "CARD_NOT_DUE",
    });

    await expect(
      caller.srs.review({ card_id: CARD_2, grade: "again" }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "NOT_FOUND",
    });
  });

  it("enforces CSRF origin check on srs.review mutations", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const foreignCtx = await createTRPCContext({
      headers: new Headers({
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
      }),
    });
    const foreignCaller = createCaller(foreignCtx);

    await expect(
      foreignCaller.srs.review({ card_id: CARD_1, grade: "good" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    const missingOriginRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/srs.review`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
        },
        body: JSON.stringify({ card_id: CARD_1, grade: "good" }),
      }),
    );
    expect(missingOriginRes.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
