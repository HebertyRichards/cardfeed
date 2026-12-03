import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const USER_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_USER = {
  id: USER_ID,
  email: "learner@example.com",
  role: "user",
  email_verified: true,
  created_at: "2026-11-01T10:00:00Z",
  plan: "free",
  status: "active",
  current_period_end: null,
  levels: [{ language: "en-US", level: "A2" }],
};

function makeAuthedHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=admin-session-token`,
    ...extra,
  });
}

function makeErrorResponse(status: number, code: string, type: string) {
  return new Response(
    JSON.stringify({
      error: {
        code,
        type,
        message: "Internal API message that must never leak",
        request_id: `req-${status}`,
      },
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("tRPC admin router", () => {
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

    await expect(caller.admin.users({})).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("enforces CSRF origin check on admin courtesy mutations", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const foreignCtx = await createTRPCContext({
      headers: new Headers({
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=admin-session-token`,
      }),
    });
    const foreignCaller = createCaller(foreignCtx);

    await expect(
      foreignCaller.admin.grantCourtesy({
        user_id: USER_ID,
        days: 14,
        reason: "Support gift",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    const missingOriginRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/admin.endCourtesy`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=admin-session-token`,
        },
        body: JSON.stringify({ user_id: USER_ID, reason: "Cancel gift" }),
      }),
    );
    expect(missingOriginRes.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("searches users, loads detail, grants and ends courtesy, and fetches AI usage and actions", async () => {
    const vipUser = {
      ...SAMPLE_USER,
      plan: "vip",
      current_period_end: "2027-01-01T00:00:00Z",
    };
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ users: [SAMPLE_USER] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_USER), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(vipUser), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_USER), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            days: 30,
            by_feature: [
              {
                feature: "tutor",
                calls: 5,
                input_tokens: 1000,
                output_tokens: 500,
                cost_usd: null,
              },
            ],
            by_day: [{ day: "2026-12-01", calls: 5, cost_usd: null }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            days: 30,
            by_plan: [
              {
                plan: "vip",
                calls: 20,
                input_tokens: 5000,
                output_tokens: 2000,
                cost_usd: 0.12,
              },
            ],
            top_users: [
              {
                user_id: USER_ID,
                email: "learner@example.com",
                plan: "vip",
                calls: 20,
                input_tokens: 5000,
                output_tokens: 2000,
                cost_usd: 0.12,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            actions: [
              {
                id: USER_ID,
                created_at: "2026-12-01T12:00:00Z",
                admin_email: "admin@example.com",
                action: "courtesy_granted",
                target_email: "learner@example.com",
                reason: "Beta reward",
                until: "2027-01-01T00:00:00Z",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders({ "x-forwarded-for": "198.51.100.10" }),
    });
    const caller = createCaller(ctx);

    const users = await caller.admin.users({ q: "learner", limit: 25 });
    expect(users.users).toHaveLength(1);

    const detail = await caller.admin.userDetail({ user_id: USER_ID });
    expect(detail.email).toBe("learner@example.com");

    const granted = await caller.admin.grantCourtesy({
      user_id: USER_ID,
      days: 30,
      reason: "Beta reward",
    });
    expect(granted.plan).toBe("vip");

    const ended = await caller.admin.endCourtesy({
      user_id: USER_ID,
      reason: "Early end",
    });
    expect(ended.plan).toBe("free");

    const userUsage = await caller.admin.userAiUsage({
      user_id: USER_ID,
      days: 30,
    });
    expect(userUsage.by_feature[0]?.cost_usd).toBeNull();

    const overview = await caller.admin.aiUsage({ days: 30 });
    expect(overview.by_plan[0]?.calls).toBe(20);

    const actions = await caller.admin.actions({
      limit: 50,
      before: "2026-12-02T00:00:00Z",
    });
    expect(actions.actions[0]?.action).toBe("courtesy_granted");

    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/admin/users?q=learner&limit=25",
    );
    expect(fetchSpy.mock.calls[1]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/users/${USER_ID}`,
    );
    expect(fetchSpy.mock.calls[2]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/users/${USER_ID}/courtesy`,
    );
    expect(fetchSpy.mock.calls[3]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/users/${USER_ID}/courtesy/end`,
    );
    expect(fetchSpy.mock.calls[4]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/users/${USER_ID}/ai-usage?days=30`,
    );
    expect(fetchSpy.mock.calls[5]?.[0]).toBe(
      "http://127.0.0.1:8000/admin/ai-usage?days=30",
    );
    expect(fetchSpy.mock.calls[6]?.[0]).toBe(
      "http://127.0.0.1:8000/admin/actions?limit=50&before=2026-12-02T00%3A00%3A00Z",
    );
  });

  it("maps 403 FORBIDDEN, 404 NOT_FOUND, and 409 PLAN_CHANGE_NOT_ALLOWED cleanly", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(makeErrorResponse(403, "FORBIDDEN", "permission"))
      .mockResolvedValueOnce(makeErrorResponse(404, "NOT_FOUND", "not_found"))
      .mockResolvedValueOnce(
        makeErrorResponse(409, "PLAN_CHANGE_NOT_ALLOWED", "conflict"),
      )
      .mockResolvedValueOnce(
        makeErrorResponse(409, "PLAN_CHANGE_NOT_ALLOWED", "conflict"),
      );

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    await expect(caller.admin.users({})).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    await expect(
      caller.admin.userDetail({ user_id: USER_ID }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "NOT_FOUND",
    });

    await expect(
      caller.admin.grantCourtesy({
        user_id: USER_ID,
        days: 30,
        reason: "Paused account",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "PLAN_CHANGE_NOT_ALLOWED",
    });

    await expect(
      caller.admin.endCourtesy({
        user_id: USER_ID,
        reason: "Not VIP",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "PLAN_CHANGE_NOT_ALLOWED",
    });
  });

  it("grants promo credits (204) and enforces CSRF and 404 mapping", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(makeErrorResponse(404, "NOT_FOUND", "not_found"));

    const foreignCtx = await createTRPCContext({
      headers: new Headers({
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=admin-session-token`,
      }),
    });
    await expect(
      createCaller(foreignCtx).admin.grantPromo({
        user_id: USER_ID,
        credits: 10,
        days: 30,
        reason: "Support gift",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "FORBIDDEN" });
    expect(fetchSpy).not.toHaveBeenCalled();

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    const res = await caller.admin.grantPromo({
      user_id: USER_ID,
      credits: 15,
      days: 45,
      reason: "  Promo reward  ",
    });
    expect(res).toEqual({ granted: true });
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/users/${USER_ID}/promo-credits`,
    );
    expect(fetchSpy.mock.calls[0]?.[1]?.method).toBe("POST");
    expect(fetchSpy.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({ credits: 15, days: 45, reason: "Promo reward" }),
    );

    await expect(
      caller.admin.grantPromo({
        user_id: USER_ID,
        credits: 10,
        days: 30,
        reason: "Unknown user",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "NOT_FOUND" });
  });

  it("loads deck queue, rules on cards and decks with version, enforces CSRF, and maps 409 CONFLICT", async () => {
    const version = "2026-12-01T12:00:00Z";
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                kind: "card",
                id: USER_ID,
                deck_id: USER_ID,
                deck_title: "Street English",
                language: "en-US",
                author_id: USER_ID,
                reason: "review",
                version,
                block_category: null,
                front: "gonna",
                back: "vou",
                example: "I'm gonna go.",
                example_back: "Eu vou.",
                usage_note: null,
                register: "informal",
                variety: "en-US",
                review_verdict: "likely_error",
                review_register: "slang",
                review_suggestion: "Suggestion text",
                review_reason: "Reason text",
                review_disputed: true,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(makeErrorResponse(409, "CONFLICT", "conflict"));

    const foreignCtx = await createTRPCContext({
      headers: new Headers({
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=admin-session-token`,
      }),
    });
    await expect(
      createCaller(foreignCtx).admin.decideDeckCard({
        card_id: USER_ID,
        approve: true,
        version,
        reason: "Looks good",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "FORBIDDEN" });
    expect(fetchSpy).not.toHaveBeenCalled();

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    const queue = await caller.admin.deckQueue({ language: "en-US", limit: 20 });
    expect(queue.items).toHaveLength(1);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/admin/decks/queue?language=en-US&limit=20",
    );

    const cardRes = await caller.admin.decideDeckCard({
      card_id: USER_ID,
      approve: true,
      version,
      reason: "Approved with typo fix",
      edit: { front: "gonna", usage_note: "" },
    });
    expect(cardRes).toEqual({ decided: true });
    expect(fetchSpy.mock.calls[1]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/decks/cards/${USER_ID}/decision`,
    );
    expect(fetchSpy.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify({
        approve: true,
        version,
        reason: "Approved with typo fix",
        edit: { front: "gonna", usage_note: null },
      }),
    );

    const deckRes = await caller.admin.decideDeck({
      deck_id: USER_ID,
      approve: false,
      version,
      category: "spam",
      reason: "Promotional deck",
    });
    expect(deckRes).toEqual({ decided: true });
    expect(fetchSpy.mock.calls[2]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/decks/${USER_ID}/decision`,
    );

    await expect(
      caller.admin.decideDeck({
        deck_id: USER_ID,
        approve: true,
        version,
        reason: "Stale decision",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "CONFLICT" });
  });
});
