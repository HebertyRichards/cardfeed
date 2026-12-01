import { describe, expect, it } from "vitest";
import {
  ReviewInSchema,
  ReviewOutSchema,
  TodayInSchema,
  TodayOutSchema,
} from "./srs";

const CARD_ID = "11111111-1111-4111-8111-111111111111";

describe("srs schemas", () => {
  it("parses TodayOut and strips unexpected fields from API responses", () => {
    const parsed = TodayOutSchema.parse({
      date: "2026-12-01",
      level: "A1",
      new_limit: 5,
      released_today: 2,
      internal_flag: true,
      new: [
        {
          card_id: CARD_ID,
          level: "A1",
          front: "actually",
          back: "na verdade",
          example: "Actually, I live nearby.",
          example_back: "Na verdade, eu moro por perto.",
          usage_note: "Falso cognato: não significa atualmente.",
          ease: 2.5,
        },
      ],
      reviews: [
        {
          card_id: CARD_ID,
          level: "A1",
          front: "morning",
          back: "manhã",
          example: "Good morning, everyone!",
          example_back: "Bom dia, pessoal!",
          usage_note: null,
        },
      ],
      reviews_total: 1,
    });

    expect(parsed).toEqual({
      date: "2026-12-01",
      level: "A1",
      new_limit: 5,
      released_today: 2,
      new: [
        {
          card_id: CARD_ID,
          level: "A1",
          front: "actually",
          back: "na verdade",
          example: "Actually, I live nearby.",
          example_back: "Na verdade, eu moro por perto.",
          usage_note: "Falso cognato: não significa atualmente.",
        },
      ],
      reviews: [
        {
          card_id: CARD_ID,
          level: "A1",
          front: "morning",
          back: "manhã",
          example: "Good morning, everyone!",
          example_back: "Bom dia, pessoal!",
          usage_note: null,
        },
      ],
      reviews_total: 1,
    });
    expect("internal_flag" in parsed).toBe(false);
    expect("ease" in parsed.new[0]!).toBe(false);
  });

  it("rejects unknown fields and invalid values on ReviewIn and TodayIn", () => {
    expect(
      ReviewInSchema.safeParse({
        card_id: CARD_ID,
        grade: "good",
        due_at: "2030-01-01T00:00:00Z",
      }).success,
    ).toBe(false);

    expect(
      ReviewInSchema.safeParse({
        card_id: "not-a-uuid",
        grade: "good",
      }).success,
    ).toBe(false);

    expect(
      ReviewInSchema.safeParse({
        card_id: CARD_ID,
        grade: "easy",
      }).success,
    ).toBe(false);

    expect(
      TodayInSchema.safeParse({
        language: "../admin",
      }).success,
    ).toBe(false);
  });

  it("parses ReviewOut and strips unexpected fields", () => {
    const parsed = ReviewOutSchema.parse({
      card_id: CARD_ID,
      due_at: "2026-12-02T03:00:00Z",
      interval_days: 1,
    });

    expect(parsed).toEqual({
      card_id: CARD_ID,
      due_at: "2026-12-02T03:00:00Z",
    });
    expect("interval_days" in parsed).toBe(false);
  });
});
