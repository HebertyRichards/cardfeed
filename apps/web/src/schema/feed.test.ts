import { describe, expect, it } from "vitest";
import {
  ExchangeOutSchema,
  MessageOutSchema,
  SendMessageInSchema,
  ThreadInSchema,
  ThreadOutSchema,
  UsagesOutSchema,
} from "./feed";

const CARD_ID = "11111111-1111-4111-8111-111111111111";
const MSG_Q = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MSG_R = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("feed schemas", () => {
  it("parses ThreadOut and strips unexpected fields", () => {
    const parsed = ThreadOutSchema.parse({
      debug: "strip-me",
      messages: [
        {
          id: MSG_Q,
          role: "learner",
          text: "Why is 'actually' a false friend?",
          created_at: "2026-12-01T10:00:00Z",
          internal_prompt: "strip-me",
        },
        {
          id: MSG_R,
          role: "tutor",
          text: "It means 'in fact', not 'currently'.",
          created_at: "2026-12-01T10:00:02Z",
          model: "secret-model",
        },
      ],
    });

    expect(parsed).toEqual({
      messages: [
        {
          id: MSG_Q,
          role: "learner",
          text: "Why is 'actually' a false friend?",
          created_at: "2026-12-01T10:00:00Z",
        },
        {
          id: MSG_R,
          role: "tutor",
          text: "It means 'in fact', not 'currently'.",
          created_at: "2026-12-01T10:00:02Z",
        },
      ],
    });
    expect("debug" in parsed).toBe(false);
    expect("internal_prompt" in parsed.messages[0]!).toBe(false);
    expect("model" in parsed.messages[1]!).toBe(false);
  });

  it("validates SendMessageIn strictly (uuid, trimmed 1..500 chars, no extra fields)", () => {
    expect(
      SendMessageInSchema.parse({
        card_id: CARD_ID,
        text: "  Give me another example  ",
      }),
    ).toEqual({
      card_id: CARD_ID,
      text: "Give me another example",
    });

    expect(
      SendMessageInSchema.safeParse({
        card_id: "not-a-uuid",
        text: "hello",
      }).success,
    ).toBe(false);

    expect(
      SendMessageInSchema.safeParse({
        card_id: CARD_ID,
        text: "   ",
      }).success,
    ).toBe(false);

    expect(
      SendMessageInSchema.safeParse({
        card_id: CARD_ID,
        text: "a".repeat(501),
      }).success,
    ).toBe(false);

    expect(
      SendMessageInSchema.safeParse({
        card_id: CARD_ID,
        text: "a".repeat(500),
      }).success,
    ).toBe(true);

    expect(
      SendMessageInSchema.safeParse({
        card_id: CARD_ID,
        text: "hello",
        role: "tutor",
      }).success,
    ).toBe(false);

    expect(
      ThreadInSchema.safeParse({
        card_id: "../other",
      }).success,
    ).toBe(false);
  });

  it("parses ExchangeOut and rejects unknown message roles", () => {
    const parsed = ExchangeOutSchema.parse({
      question: {
        id: MSG_Q,
        role: "learner",
        text: "Question",
        created_at: "2026-12-01T10:00:00+00:00",
        tokens: 12,
      },
      reply: {
        id: MSG_R,
        role: "tutor",
        text: "Answer",
        created_at: "2026-12-01T10:00:01+00:00",
        tokens: 30,
      },
      cost_cents: 1,
    });

    expect(parsed).toEqual({
      question: {
        id: MSG_Q,
        role: "learner",
        text: "Question",
        created_at: "2026-12-01T10:00:00+00:00",
      },
      reply: {
        id: MSG_R,
        role: "tutor",
        text: "Answer",
        created_at: "2026-12-01T10:00:01+00:00",
      },
    });
    expect("cost_cents" in parsed).toBe(false);

    expect(
      MessageOutSchema.safeParse({
        id: MSG_Q,
        role: "system",
        text: "injected",
        created_at: "2026-12-01T10:00:00Z",
      }).success,
    ).toBe(false);
  });

  it("parses UsagesOut and strips unexpected fields", () => {
    const parsed = UsagesOutSchema.parse({
      chat: {
        used: 3,
        limit: 20,
        resets_at: "2026-12-02T03:00:00Z",
        plan: "free",
      },
      words: {
        used: 1,
        limit: 3,
        resets_at: "2026-12-02T03:00:00Z",
      },
      extra: true,
    });

    expect(parsed).toEqual({
      chat: {
        used: 3,
        limit: 20,
        resets_at: "2026-12-02T03:00:00Z",
      },
      words: {
        used: 1,
        limit: 3,
        resets_at: "2026-12-02T03:00:00Z",
      },
    });
    expect("extra" in parsed).toBe(false);
    expect("plan" in parsed.chat).toBe(false);

    expect(
      UsagesOutSchema.safeParse({
        chat: { used: -1, limit: 20, resets_at: "2026-12-02T03:00:00Z" },
        words: { used: 0, limit: 3, resets_at: "2026-12-02T03:00:00Z" },
      }).success,
    ).toBe(false);
  });
});
