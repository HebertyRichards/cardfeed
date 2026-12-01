import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const ATTEMPT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CARD_1 = "11111111-1111-4111-8111-111111111111";

function makeAuthedHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
    ...extra,
  });
}

describe("tRPC exams router", () => {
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

  it("rejects status, start, and submit without a session cookie", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ctx = await createTRPCContext({
      headers: new Headers({ origin: SITE_URL }),
    });
    const caller = createCaller(ctx);

    await expect(
      caller.exams.status({ language: "en-US" }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    await expect(
      caller.exams.start({ language: "en-US" }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    await expect(
      caller.exams.submit({
        exam_attempt_id: ATTEMPT_ID,
        answers: [{ question_id: 0, option: 1 }],
      }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("status calls GET /exams/en-US/status with Bearer token and strips extra fields", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          level: "A1",
          next_level: "A2",
          unlocked: true,
          cards_total: 20,
          cards_reviewed: 20,
          retry_at: null,
          open_attempt_id: ATTEMPT_ID,
          internal_flag: "strip-me",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders({ "x-forwarded-for": "198.51.100.42" }),
    });
    const caller = createCaller(ctx);

    const result = await caller.exams.status({ language: "en-US" });

    expect(result).toEqual({
      level: "A1",
      next_level: "A2",
      unlocked: true,
      cards_total: 20,
      cards_reviewed: 20,
      retry_at: null,
      open_attempt_id: ATTEMPT_ID,
    });
    expect("internal_flag" in result).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("http://127.0.0.1:8000/exams/en-US/status");
    expect(init?.method).toBe("GET");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
      "X-Client-IP": "198.51.100.42",
    });
  });

  it("start calls POST /exams/en-US/attempts (201) and strips answer keys", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          exam_attempt_id: ATTEMPT_ID,
          level: "A1",
          expires_at: "2026-12-01T15:30:00Z",
          questions: [
            {
              question_id: 0,
              kind: "cloze",
              prompt: "I drink ____ every morning.",
              options: ["coffee", "train", "house", "paper"],
              answer: 0,
              card_id: CARD_1,
            },
          ],
          server_seed: "strip-me",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    const result = await caller.exams.start({ language: "en-US" });

    expect(result).toEqual({
      exam_attempt_id: ATTEMPT_ID,
      level: "A1",
      expires_at: "2026-12-01T15:30:00Z",
      questions: [
        {
          question_id: 0,
          kind: "cloze",
          prompt: "I drink ____ every morning.",
          options: ["coffee", "train", "house", "paper"],
        },
      ],
    });
    expect("server_seed" in result).toBe(false);
    expect("answer" in result.questions[0]!).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("http://127.0.0.1:8000/exams/en-US/attempts");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
    });
  });

  it("submit posts only answers to /exams/attempts/{id}/submission and strips extra fields", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          score_percent: 80,
          passed: true,
          level: "A2",
          cards_to_review: [],
          retry_at: null,
          graded_by: "strip-me",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({
      headers: makeAuthedHeaders(),
    });
    const caller = createCaller(ctx);

    const result = await caller.exams.submit({
      exam_attempt_id: ATTEMPT_ID,
      answers: [
        { question_id: 0, option: 2 },
        { question_id: 1, option: 0 },
      ],
    });

    expect(result).toEqual({
      score_percent: 80,
      passed: true,
      level: "A2",
      cards_to_review: [],
      retry_at: null,
    });
    expect("graded_by" in result).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(
      `http://127.0.0.1:8000/exams/attempts/${ATTEMPT_ID}/submission`,
    );
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(
      JSON.stringify({
        answers: [
          { question_id: 0, option: 2 },
          { question_id: 1, option: 0 },
        ],
      }),
    );
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer valid-session-token",
    });
  });

  it("maps 409 exam conflict codes and 404 without leaking FastAPI messages", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "EXAM_LOCKED",
              type: "conflict",
              message: "Internal locked text",
              request_id: "req-1",
            },
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "EXAM_COOLDOWN",
              type: "conflict",
              message: "Internal cooldown text",
              request_id: "req-2",
            },
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "EXAM_EXPIRED",
              type: "conflict",
              message: "Internal expired text",
              request_id: "req-3",
            },
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "EXAM_ALREADY_SUBMITTED",
              type: "conflict",
              message: "Internal duplicate text",
              request_id: "req-4",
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
              message: "Attempt belongs to another user",
              request_id: "req-5",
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
      caller.exams.start({ language: "en-US" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "EXAM_LOCKED",
    });

    await expect(
      caller.exams.start({ language: "en-US" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "EXAM_COOLDOWN",
    });

    await expect(
      caller.exams.submit({ exam_attempt_id: ATTEMPT_ID, answers: [] }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "EXAM_EXPIRED",
    });

    await expect(
      caller.exams.submit({ exam_attempt_id: ATTEMPT_ID, answers: [] }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "EXAM_ALREADY_SUBMITTED",
    });

    await expect(
      caller.exams.submit({ exam_attempt_id: ATTEMPT_ID, answers: [] }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "NOT_FOUND",
    });
  });

  it("enforces CSRF origin check on exams.start and exams.submit mutations", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const foreignCtx = await createTRPCContext({
      headers: new Headers({
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
      }),
    });
    const foreignCaller = createCaller(foreignCtx);

    await expect(
      foreignCaller.exams.start({ language: "en-US" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    await expect(
      foreignCaller.exams.submit({ exam_attempt_id: ATTEMPT_ID, answers: [] }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });

    const missingOriginStart = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/exams.start`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
        },
        body: JSON.stringify({ language: "en-US" }),
      }),
    );
    expect(missingOriginStart.status).toBe(403);

    const missingOriginSubmit = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/exams.submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=valid-session-token`,
        },
        body: JSON.stringify({ exam_attempt_id: ATTEMPT_ID, answers: [] }),
      }),
    );
    expect(missingOriginSubmit.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
