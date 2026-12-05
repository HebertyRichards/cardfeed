import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const CARD_1 = "11111111-1111-4111-8111-111111111111";
const CARD_2 = "22222222-2222-4222-8222-222222222222";
const CARD_PERSONAL = "55555555-5555-4555-8555-555555555555";

const SAMPLE_TODAY = {
  date: "2026-12-01",
  level: "A1",
  new_limit: 5,
  released_today: 2,
  new: [
    {
      card_id: CARD_1,
      source: "official",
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
      source: "personal",
      level: "A1",
      front: "help",
      back: "ajuda",
      example: "Thank you for your help.",
      example_back: "Obrigado pela sua ajuda.",
      usage_note: null,
    },
  ],
  reviews_total: 1,
  next_review_at: "2026-12-01T10:10:00Z",
  debug_extra: "strip-me",
};

const SAMPLE_PERSONAL_CARD = {
  card_id: CARD_PERSONAL,
  source: "personal",
  level: "A1",
  front: "serendipity",
  back: "acaso feliz",
  example: "Meeting her there was pure serendipity.",
  example_back: "Encontrá-la lá foi um puro acaso feliz.",
  usage_note: null,
  owner_id: "strip-me",
};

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
        message: "Internal FastAPI text",
        request_id: `req-${status}`,
      },
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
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

  it("rejects today, review, words, addWord and deleteWord without a session cookie", async () => {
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

    await expect(
      caller.srs.words({ language: "en-US" }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    await expect(
      caller.srs.addWord({ language: "en-US", word: "serendipity" }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    await expect(
      caller.srs.deleteWord({ card_id: CARD_PERSONAL }),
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
          source: "official",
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
          source: "personal",
          level: "A1",
          front: "help",
          back: "ajuda",
          example: "Thank you for your help.",
          example_back: "Obrigado pela sua ajuda.",
          usage_note: null,
        },
      ],
      reviews_total: 1,
      next_review_at: "2026-12-01T10:10:00Z",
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

  it("words calls GET /srs/en-US/words and strips extra fields", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          words: [SAMPLE_PERSONAL_CARD],
          extra: "strip-me",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    const result = await caller.srs.words({ language: "en-US" });

    expect(result).toEqual({
      words: [
        {
          card_id: CARD_PERSONAL,
          source: "personal",
          level: "A1",
          front: "serendipity",
          back: "acaso feliz",
          example: "Meeting her there was pure serendipity.",
          example_back: "Encontrá-la lá foi um puro acaso feliz.",
          usage_note: null,
        },
      ],
    });
    expect("extra" in result).toBe(false);
    expect("owner_id" in result.words[0]!).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("http://127.0.0.1:8000/srs/en-US/words");
    expect(init?.method).toBe("GET");
  });

  it("addWord posts trimmed word to /srs/en-US/words (201) and deleteWord calls DELETE /srs/words/{card_id} (204)", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_PERSONAL_CARD), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    const added = await caller.srs.addWord({
      language: "en-US",
      word: "  serendipity  ",
    });
    expect(added).toEqual({
      card_id: CARD_PERSONAL,
      source: "personal",
      level: "A1",
      front: "serendipity",
      back: "acaso feliz",
      example: "Meeting her there was pure serendipity.",
      example_back: "Encontrá-la lá foi um puro acaso feliz.",
      usage_note: null,
    });
    expect("owner_id" in added).toBe(false);

    const [addUrl, addInit] = fetchSpy.mock.calls[0]!;
    expect(addUrl).toBe("http://127.0.0.1:8000/srs/en-US/words");
    expect(addInit?.method).toBe("POST");
    expect(addInit?.body).toBe(JSON.stringify({ word: "serendipity" }));

    const deleted = await caller.srs.deleteWord({ card_id: CARD_PERSONAL });
    expect(deleted).toEqual({ deleted: true });

    const [delUrl, delInit] = fetchSpy.mock.calls[1]!;
    expect(delUrl).toBe(`http://127.0.0.1:8000/srs/words/${CARD_PERSONAL}`);
    expect(delInit?.method).toBe("DELETE");
  });

  it("maps review, addWord and deleteWord error codes without leaking FastAPI messages", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        makeApiErrorResponse(409, "CARD_NOT_DUE", "conflict"),
      )
      .mockResolvedValueOnce(
        makeApiErrorResponse(404, "NOT_FOUND", "not_found"),
      )
      .mockResolvedValueOnce(
        makeApiErrorResponse(403, "EMAIL_NOT_VERIFIED", "permission"),
      )
      .mockResolvedValueOnce(
        makeApiErrorResponse(409, "WORD_EXISTS", "conflict"),
      )
      .mockResolvedValueOnce(
        makeApiErrorResponse(422, "PROMPT_REJECTED", "validation"),
      )
      .mockResolvedValueOnce(
        makeApiErrorResponse(429, "AI_LIMIT_REACHED", "rate_limit"),
      )
      .mockResolvedValueOnce(
        makeApiErrorResponse(503, "AI_UNAVAILABLE", "unavailable"),
      )
      .mockResolvedValueOnce(
        makeApiErrorResponse(404, "NOT_FOUND", "not_found"),
      );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.srs.review({ card_id: CARD_2, grade: "good" }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "CARD_NOT_DUE" });

    await expect(
      caller.srs.review({ card_id: CARD_2, grade: "again" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "NOT_FOUND" });

    await expect(
      caller.srs.addWord({ language: "en-US", word: "serendipity" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "EMAIL_NOT_VERIFIED",
    });

    await expect(
      caller.srs.addWord({ language: "en-US", word: "serendipity" }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "WORD_EXISTS" });

    await expect(
      caller.srs.addWord({ language: "en-US", word: "bad prompt" }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      message: "PROMPT_REJECTED",
    });

    await expect(
      caller.srs.addWord({ language: "en-US", word: "serendipity" }),
    ).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "AI_LIMIT_REACHED",
    });

    await expect(
      caller.srs.addWord({ language: "en-US", word: "serendipity" }),
    ).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "AI_UNAVAILABLE",
    });

    await expect(
      caller.srs.deleteWord({ card_id: CARD_PERSONAL }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "NOT_FOUND" });

    expect(fetchSpy).toHaveBeenCalledTimes(8);
  });

  it("enforces CSRF origin check on srs.review, srs.addWord and srs.deleteWord mutations", async () => {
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
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "FORBIDDEN" });

    await expect(
      foreignCaller.srs.addWord({ language: "en-US", word: "serendipity" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "FORBIDDEN" });

    await expect(
      foreignCaller.srs.deleteWord({ card_id: CARD_PERSONAL }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "FORBIDDEN" });

    const missingOriginRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/srs.addWord`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
        },
        body: JSON.stringify({ language: "en-US", word: "serendipity" }),
      }),
    );
    expect(missingOriginRes.status).toBe(403);

    const missingOriginDel = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/srs.deleteWord`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
        },
        body: JSON.stringify({ card_id: CARD_PERSONAL }),
      }),
    );
    expect(missingOriginDel.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
