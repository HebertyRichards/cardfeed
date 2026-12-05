import { describe, expect, it } from "vitest";
import {
  AddWordInSchema,
  DeleteWordInSchema,
  DeleteWordOutSchema,
  ReviewInSchema,
  ReviewOutSchema,
  TodayInSchema,
  TodayOutSchema,
  WordsInSchema,
  WordsOutSchema,
} from "./srs";

const CARD_ID = "11111111-1111-4111-8111-111111111111";

describe("srs schemas", () => {
  it("parses TodayOut with card source and strips unexpected fields from API responses", () => {
    const parsed = TodayOutSchema.parse({
      date: "2026-12-01",
      level: "A1",
      new_limit: 5,
      released_today: 2,
      internal_flag: true,
      new: [
        {
          card_id: CARD_ID,
          source: "official",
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
          source: "personal",
          level: "A1",
          front: "morning",
          back: "manhã",
          example: "Good morning, everyone!",
          example_back: "Bom dia, pessoal!",
          usage_note: null,
        },
      ],
      reviews_total: 1,
      next_review_at: "2026-12-01T10:10:00Z",
    });

    expect(parsed).toEqual({
      date: "2026-12-01",
      level: "A1",
      new_limit: 5,
      released_today: 2,
      new: [
        {
          card_id: CARD_ID,
          source: "official",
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
          source: "personal",
          level: "A1",
          front: "morning",
          back: "manhã",
          example: "Good morning, everyone!",
          example_back: "Bom dia, pessoal!",
          usage_note: null,
        },
      ],
      reviews_total: 1,
      next_review_at: "2026-12-01T10:10:00Z",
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

  it("validates personal words inputs strictly and strips extra fields on outputs", () => {
    expect(
      AddWordInSchema.parse({
        language: "en-US",
        word: "  serendipity  ",
      }),
    ).toEqual({
      language: "en-US",
      word: "serendipity",
    });

    expect(
      AddWordInSchema.safeParse({ language: "en-US", word: "   " }).success,
    ).toBe(false);
    expect(
      AddWordInSchema.safeParse({
        language: "en-US",
        word: "a".repeat(41),
      }).success,
    ).toBe(false);
    expect(
      AddWordInSchema.safeParse({
        language: "en-US",
        word: "a".repeat(40),
      }).success,
    ).toBe(true);
    expect(
      AddWordInSchema.safeParse({
        language: "../etc",
        word: "hello",
      }).success,
    ).toBe(false);
    expect(
      AddWordInSchema.safeParse({
        language: "en-US",
        word: "hello",
        source: "official",
      }).success,
    ).toBe(false);

    expect(WordsInSchema.safeParse({ language: "en-US" }).success).toBe(true);
    expect(WordsInSchema.safeParse({ language: "pt-BR" }).success).toBe(false);

    expect(DeleteWordInSchema.safeParse({ card_id: CARD_ID }).success).toBe(
      true,
    );
    expect(DeleteWordInSchema.safeParse({ card_id: "../123" }).success).toBe(
      false,
    );
    expect(
      DeleteWordInSchema.safeParse({ card_id: CARD_ID, force: true }).success,
    ).toBe(false);
    expect(DeleteWordOutSchema.parse({ deleted: true, extra: 1 })).toEqual({
      deleted: true,
    });

    const wordsOut = WordsOutSchema.parse({
      words: [
        {
          card_id: CARD_ID,
          source: "personal",
          level: "A1",
          front: "serendipity",
          back: "acaso feliz",
          example: "Finding that book was pure serendipity.",
          example_back: "Encontrar aquele livro foi um puro acaso feliz.",
          usage_note: null,
          register: "slang",
          owner_id: "strip-me",
        },
      ],
      total: 1,
    });
    expect(wordsOut.words).toHaveLength(1);
    expect(wordsOut.words[0]?.register).toBe("slang");
    expect("owner_id" in wordsOut.words[0]!).toBe(false);
    expect("total" in wordsOut).toBe(false);

    const officialWithNullRegister = TodayOutSchema.parse({
      date: "2026-12-01",
      level: "A1",
      new_limit: 5,
      released_today: 1,
      new: [
        {
          card_id: CARD_ID,
          source: "official",
          level: "A1",
          front: "hello",
          back: "olá",
          example: "Hello there.",
          example_back: "Olá.",
          usage_note: null,
          register: null,
        },
      ],
      reviews: [],
      reviews_total: 0,
      next_review_at: null,
    });
    expect(officialWithNullRegister.new[0]?.register).toBeNull();
    expect(officialWithNullRegister.next_review_at).toBeNull();

    expect(
      TodayOutSchema.safeParse({
        date: "2026-12-01",
        level: "A1",
        new_limit: 5,
        released_today: 0,
        new: [],
        reviews: [],
        reviews_total: 0,
        next_review_at: "2026-12-01T10:10:00",
      }).success,
    ).toBe(false);
  });
});
