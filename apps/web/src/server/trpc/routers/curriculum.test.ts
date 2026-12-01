import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const CARD_ID = "11111111-1111-4111-8111-111111111111";

function makeAuthedHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
    ...extra,
  });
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
        new Response(
          JSON.stringify({
            error: {
              code: "NOT_FOUND",
              type: "not_found",
              message: "Card is not published",
              request_id: "req-404",
            },
          }),
          { status: 404, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "TOO_MANY_REQUESTS",
              type: "rate_limit",
              message: "card-report:user-1 exceeded 20/day",
              request_id: "req-429",
            },
          }),
          { status: 429, headers: { "Content-Type": "application/json" } },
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

  it("enforces CSRF origin check on curriculum.report mutations", async () => {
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
});
