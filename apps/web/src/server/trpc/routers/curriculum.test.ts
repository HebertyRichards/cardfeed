import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const CARD_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_ADMIN_CARD = {
  id: CARD_ID,
  level: "A1",
  position: 1,
  status: "draft",
  flag: "ai_review",
  flag_note: "Check nuance",
  rank: 15,
  front: "actually",
  back: "na verdade",
  example: "Actually, I moved here last year.",
  example_back: "Na verdade, eu me mudei para cá no ano passado.",
  usage_note: "False friend.",
  part_of_speech: "adverb",
};

function makeAuthedHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
    ...extra,
  });
}

function makeErrorResponse(
  status: number,
  code: string,
  type: string,
  message = "internal detail",
) {
  return new Response(
    JSON.stringify({
      error: {
        code,
        type,
        message,
        request_id: `req-${status}`,
      },
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("tRPC curriculum router", () => {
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

  it("rejects report without a session cookie", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ctx = await createTRPCContext({
      headers: new Headers({ origin: SITE_URL }),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.curriculum.report({ card_id: CARD_ID }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("posts to /curriculum/cards/{card_id}/report with no body and accepts 204", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders({ "x-forwarded-for": "198.51.100.42" }),
    });
    const caller = createCaller(ctx);

    const result = await caller.curriculum.report({ card_id: CARD_ID });
    expect(result).toEqual({ reported: true });

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(`http://127.0.0.1:8000/curriculum/cards/${CARD_ID}/report`);
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeUndefined();
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
      "X-Client-IP": "198.51.100.42",
    });
  });

  it("maps 404 NOT_FOUND and 429 TOO_MANY_REQUESTS without leaking FastAPI messages", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        makeErrorResponse(404, "NOT_FOUND", "not_found", "Card is not published"),
      )
      .mockResolvedValueOnce(
        makeErrorResponse(
          429,
          "TOO_MANY_REQUESTS",
          "rate_limit",
          "card-report:user-1 exceeded 20/day",
        ),
      );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.curriculum.report({ card_id: CARD_ID }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "NOT_FOUND",
    });

    await expect(
      caller.curriculum.report({ card_id: CARD_ID }),
    ).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "TOO_MANY_REQUESTS",
    });
  });

  it("enforces CSRF origin check on curriculum mutations", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const foreignCtx = await createTRPCContext({
      headers: new Headers({
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
      }),
    });
    const foreignCaller = createCaller(foreignCtx);

    await expect(
      foreignCaller.curriculum.report({ card_id: CARD_ID }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    await expect(
      foreignCaller.curriculum.publishLevel({ language: "en-US", level: "A1" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    const missingOriginRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/curriculum.report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
        },
        body: JSON.stringify({ card_id: CARD_ID }),
      }),
    );
    expect(missingOriginRes.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects extra fields such as free-text report reasons", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.curriculum.report({
        card_id: CARD_ID,
        ...({ reason: "wrong translation" } as object),
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("lists and saves languages, reads and sets level bands, imports words, and fills drafts", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { code: "en-US", name: "English (US)", target: true, native: false },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: "es-ES",
            name: "Spanish",
            target: true,
            native: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ A1: 700, A2: 1800 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ A1: 500, A2: 1500 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ added: 1, skipped: 1 }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ filled: 10, flagged: 2, pending: 40 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    expect(await caller.curriculum.languages()).toEqual({
      languages: [
        { code: "en-US", name: "English (US)", target: true, native: false },
      ],
    });
    expect(
      await caller.curriculum.saveLanguage({
        code: "es-ES",
        name: "Spanish",
        target: true,
        native: true,
      }),
    ).toEqual({
      code: "es-ES",
      name: "Spanish",
      target: true,
      native: true,
    });
    expect(
      await caller.curriculum.bands({
        language: "en-US",
      }),
    ).toEqual({ bands: { A1: 700, A2: 1800 } });
    expect(
      await caller.curriculum.setBands({
        language: "en-US",
        bands: { A1: 500, A2: 1500 },
      }),
    ).toEqual({ bands: { A1: 500, A2: 1500 } });
    expect(
      await caller.curriculum.importWords({
        language: "en-US",
        source_name: "OpenSubtitles",
        license: "CC-BY-SA-4.0",
        words: [
          { rank: 1, word: "hello" },
          { rank: 2, word: "world" },
        ],
      }),
    ).toEqual({ added: 1, skipped: 1 });
    expect(
      await caller.curriculum.fillDrafts({
        language: "en-US",
        native: "pt-BR",
      }),
    ).toEqual({ filled: 10, flagged: 2, pending: 40 });

    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/curriculum/languages",
    );
    expect(fetchSpy.mock.calls[1]?.[1]?.method).toBe("PUT");
    expect(fetchSpy.mock.calls[2]?.[0]).toBe(
      "http://127.0.0.1:8000/curriculum/en-US/bands",
    );
    expect(fetchSpy.mock.calls[2]?.[1]?.method).toBe("GET");
    expect(fetchSpy.mock.calls[3]?.[0]).toBe(
      "http://127.0.0.1:8000/curriculum/en-US/bands",
    );
    expect(fetchSpy.mock.calls[3]?.[1]?.method).toBe("PUT");
    expect(fetchSpy.mock.calls[4]?.[0]).toBe(
      "http://127.0.0.1:8000/curriculum/en-US/imports",
    );
    expect(fetchSpy.mock.calls[5]?.[0]).toBe(
      "http://127.0.0.1:8000/curriculum/en-US/drafts/fill?native=pt-BR",
    );
  });

  it("lists, edits, publishes, drops cards, and bulk-publishes a level", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify([SAMPLE_ADMIN_CARD]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...SAMPLE_ADMIN_CARD, back: "na verdade (edit)" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...SAMPLE_ADMIN_CARD,
            status: "published",
            flag: null,
            flag_note: null,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...SAMPLE_ADMIN_CARD,
            status: "dropped",
            flag: null,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ published: 12, flagged: 3 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    expect(
      await caller.curriculum.listCards({
        language: "en-US",
        level: "A1",
        status: "draft",
        flagged: true,
        native: "pt-BR",
      }),
    ).toEqual({ cards: [SAMPLE_ADMIN_CARD] });

    const edited = await caller.curriculum.updateCard({
      card_id: CARD_ID,
      native: "pt-BR",
      back: "na verdade (edit)",
    });
    expect(edited.back).toBe("na verdade (edit)");

    const published = await caller.curriculum.publishCard({
      card_id: CARD_ID,
      native: "pt-BR",
    });
    expect(published.status).toBe("published");

    const dropped = await caller.curriculum.dropCard({ card_id: CARD_ID });
    expect(dropped.status).toBe("dropped");

    expect(
      await caller.curriculum.publishLevel({
        language: "en-US",
        level: "A1",
        native: "pt-BR",
      }),
    ).toEqual({ published: 12, flagged: 3 });

    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/curriculum/en-US/A1/cards?status=draft&flagged=true&native=pt-BR",
    );
    expect(fetchSpy.mock.calls[1]?.[0]).toBe(
      `http://127.0.0.1:8000/curriculum/cards/${CARD_ID}?native=pt-BR`,
    );
    expect(fetchSpy.mock.calls[1]?.[1]?.method).toBe("PATCH");
    expect(fetchSpy.mock.calls[2]?.[0]).toBe(
      `http://127.0.0.1:8000/curriculum/cards/${CARD_ID}/publish?native=pt-BR`,
    );
    expect(fetchSpy.mock.calls[3]?.[0]).toBe(
      `http://127.0.0.1:8000/curriculum/cards/${CARD_ID}/drop`,
    );
    expect(fetchSpy.mock.calls[4]?.[0]).toBe(
      "http://127.0.0.1:8000/curriculum/en-US/A1/publish?native=pt-BR",
    );
  });

  it("maps CARD_INCOMPLETE, LEVEL_BANDS_MISSING, FORBIDDEN, and TEMPORARILY_UNAVAILABLE on admin mutations", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        makeErrorResponse(409, "CARD_INCOMPLETE", "conflict"),
      )
      .mockResolvedValueOnce(
        makeErrorResponse(409, "LEVEL_BANDS_MISSING", "conflict"),
      )
      .mockResolvedValueOnce(makeErrorResponse(403, "FORBIDDEN", "permission"))
      .mockResolvedValueOnce(
        makeErrorResponse(503, "TEMPORARILY_UNAVAILABLE", "unavailable"),
      );

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    await expect(
      caller.curriculum.publishCard({ card_id: CARD_ID }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "CARD_INCOMPLETE",
    });

    await expect(
      caller.curriculum.importWords({
        language: "en-US",
        source_name: "List",
        license: "MIT",
        words: [{ rank: 1, word: "hello" }],
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "LEVEL_BANDS_MISSING",
    });

    await expect(caller.curriculum.languages()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    await expect(
      caller.curriculum.fillDrafts({ language: "en-US" }),
    ).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "TEMPORARILY_UNAVAILABLE",
    });
  });
});
