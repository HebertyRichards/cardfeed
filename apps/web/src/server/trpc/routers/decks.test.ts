import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const DECK_ID = "11111111-1111-4111-8111-111111111111";
const CARD_ID = "22222222-2222-4222-8222-222222222222";

const SAMPLE_DECK = {
  deck_id: DECK_ID,
  language: "en-US",
  kind: "custom",
  title: "Everyday slang",
  description: "Casual phrases",
  active: true,
  card_count: 1,
  created_at: "2026-12-01T10:00:00Z",
  visibility: "private",
  public_state: null,
  block_category: null,
  appealed: false,
};

const SAMPLE_CARD = {
  card_id: CARD_ID,
  deck_id: DECK_ID,
  position: 1,
  front: "gonna",
  back: "vou",
  example: "I'm gonna grab lunch.",
  example_back: "Eu vou almoçar.",
  usage_note: "Contração informal.",
  register: "informal",
  variety: "en-US",
  public_state: null,
  block_category: null,
  appealed: false,
  review_verdict: "ok",
  review_register: "informal",
  review_suggestion: null,
  review_reason: null,
  review_disputed: false,
};

function makeAuthedHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=learner-session-token`,
    ...extra,
  });
}

function makeErrorResponse(status: number, code: string, type: string) {
  return new Response(
    JSON.stringify({
      error: {
        code,
        type,
        message: "Internal API error message",
        request_id: `req-${status}`,
      },
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("tRPC decks router", () => {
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

  it("rejects calls without a session cookie", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ctx = await createTRPCContext({
      headers: new Headers({ origin: SITE_URL }),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.decks.list({ language: "en-US" }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("enforces CSRF origin check on deck mutations", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const foreignCtx = await createTRPCContext({
      headers: new Headers({
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=learner-session-token`,
      }),
    });
    const foreignCaller = createCaller(foreignCtx);

    await expect(
      foreignCaller.decks.create({
        language: "en-US",
        title: "Slang",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    const missingOriginRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/decks.publish`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=learner-session-token`,
        },
        body: JSON.stringify({ deck_id: DECK_ID }),
      }),
    );
    expect(missingOriginRes.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("lists, creates, updates, deletes decks and manages cards, publish, unpublish, appeals, and dispute", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            decks: [{ ...SAMPLE_DECK, owner_id: "strip-owner" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_DECK), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...SAMPLE_DECK, active: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ cards: [SAMPLE_CARD] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_CARD), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...SAMPLE_CARD, register: "slang" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...SAMPLE_CARD, review_disputed: true }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            deck: { ...SAMPLE_DECK, visibility: "public", public_state: "listed" },
            listed: 1,
            pending: 0,
            flagged: 0,
            blocked: 0,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_DECK), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders({ "x-forwarded-for": "198.51.100.7" }),
    });
    const caller = createCaller(ctx);

    const listed = await caller.decks.list({ language: "en-US" });
    expect(listed.decks).toHaveLength(1);
    expect("owner_id" in listed.decks[0]!).toBe(false);

    const created = await caller.decks.create({
      language: "en-US",
      title: "  Everyday slang  ",
      description: "   ",
    });
    expect(created.deck_id).toBe(DECK_ID);
    expect(fetchSpy.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify({ title: "Everyday slang", description: null }),
    );

    const updated = await caller.decks.update({
      deck_id: DECK_ID,
      active: false,
    });
    expect(updated.active).toBe(false);

    const cards = await caller.decks.cards({ deck_id: DECK_ID });
    expect(cards.cards).toHaveLength(1);

    const addedCard = await caller.decks.addCard({
      deck_id: DECK_ID,
      front: "gonna",
      back: "vou",
      example: "I'm gonna grab lunch.",
      example_back: "Eu vou almoçar.",
      usage_note: "",
      register: "informal",
      variety: "en-US",
    });
    expect(addedCard.card_id).toBe(CARD_ID);

    const updatedCard = await caller.decks.updateCard({
      card_id: CARD_ID,
      register: "slang",
    });
    expect(updatedCard.register).toBe("slang");

    const disputed = await caller.decks.disputeCard({ card_id: CARD_ID });
    expect(disputed.review_disputed).toBe(true);

    const published = await caller.decks.publish({ deck_id: DECK_ID });
    expect(published.listed).toBe(1);

    expect(await caller.decks.appealDeck({ deck_id: DECK_ID })).toEqual({
      appealed: true,
    });
    expect(await caller.decks.appealCard({ card_id: CARD_ID })).toEqual({
      appealed: true,
    });

    const unpublished = await caller.decks.unpublish({ deck_id: DECK_ID });
    expect(unpublished.visibility).toBe("private");

    expect(await caller.decks.deleteCard({ card_id: CARD_ID })).toEqual({
      deleted: true,
    });
    expect(await caller.decks.remove({ deck_id: DECK_ID })).toEqual({
      deleted: true,
    });

    expect(fetchSpy.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/decks/en-US");
    expect(fetchSpy.mock.calls[7]?.[0]).toBe(
      `http://127.0.0.1:8000/decks/${DECK_ID}/publish`,
    );
    expect(fetchSpy.mock.calls[8]?.[0]).toBe(
      `http://127.0.0.1:8000/decks/${DECK_ID}/appeal`,
    );
    expect(fetchSpy.mock.calls[9]?.[0]).toBe(
      `http://127.0.0.1:8000/decks/cards/${CARD_ID}/appeal`,
    );
  });

  it("searches public decks, views public cards, copies public decks, and maps deck error codes", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            decks: [
              {
                deck_id: DECK_ID,
                language: "en-US",
                title: "Street English",
                description: "Slang",
                card_count: 5,
                author_id: "strip-author",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            deck: {
              deck_id: DECK_ID,
              language: "en-US",
              title: "Street English",
              description: "Slang",
              card_count: 1,
            },
            cards: [
              {
                front: "gonna",
                back: "vou",
                example: "I'm gonna go.",
                example_back: "Eu vou.",
                usage_note: null,
                register: "informal",
                variety: "en-US",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_DECK), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        makeErrorResponse(409, "DECK_LIMIT_REACHED", "conflict"),
      )
      .mockResolvedValueOnce(
        makeErrorResponse(422, "CARD_CHECK_FAILED", "validation"),
      )
      .mockResolvedValueOnce(
        makeErrorResponse(409, "APPEAL_NOT_ALLOWED", "conflict"),
      )
      .mockResolvedValueOnce(
        makeErrorResponse(409, "DECK_EMPTY", "conflict"),
      );

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    const searchRes = await caller.decks.publicList({
      language: "en-US",
      q: "street",
    });
    expect(searchRes.decks).toHaveLength(1);
    expect("author_id" in searchRes.decks[0]!).toBe(false);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/decks/public/en-US?q=street",
    );

    const preview = await caller.decks.publicCards({ deck_id: DECK_ID });
    expect(preview.cards).toHaveLength(1);
    expect(fetchSpy.mock.calls[1]?.[0]).toBe(
      `http://127.0.0.1:8000/decks/public/${DECK_ID}/cards`,
    );

    const copied = await caller.decks.copyPublic({ deck_id: DECK_ID });
    expect(copied.deck_id).toBe(DECK_ID);
    expect(fetchSpy.mock.calls[2]?.[0]).toBe(
      `http://127.0.0.1:8000/decks/public/${DECK_ID}/copy`,
    );

    await expect(
      caller.decks.create({ language: "en-US", title: "Sixth deck" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "DECK_LIMIT_REACHED",
    });

    await expect(
      caller.decks.addCard({
        deck_id: DECK_ID,
        front: "gonna",
        back: "vou",
        example: "Missing the word.",
        example_back: "Sem a palavra.",
        register: "informal",
        variety: "en-US",
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      message: "CARD_CHECK_FAILED",
    });

    await expect(
      caller.decks.appealCard({ card_id: CARD_ID }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "APPEAL_NOT_ALLOWED",
    });

    await expect(
      caller.decks.publish({ deck_id: DECK_ID }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "DECK_EMPTY",
    });
  });
});
