import { describe, expect, it } from "vitest";
import {
  AdminCardOutSchema,
  BandsMapSchema,
  CardFlagSchema,
  CardInSchema,
  CardPatchInSchema,
  CardSchema,
  CardStatusSchema,
  ImportInSchema,
  LanguageCodeSchema,
  LanguageInSchema,
  LanguageSchema,
  LevelSchema,
  ReportCardInSchema,
  ReportCardOutSchema,
  UpdateAdminCardInSchema,
} from "./curriculum";

const CARD_ID = "550e8400-e29b-41d4-a716-446655440000";

describe("curriculum schemas", () => {
  it("strips extra fields from API CardOut and AdminCardOut responses", () => {
    const parsed = CardSchema.parse({
      id: CARD_ID,
      language: "en-US",
      level: "A1",
      position: 1,
      front: "Good morning",
      back: "Bom dia",
      example: "Good morning, everyone!",
      created_at: "2026-01-01T00:00:00Z",
      internal_notes: "should-be-stripped",
    });

    expect(parsed).toEqual({
      id: CARD_ID,
      language: "en-US",
      level: "A1",
      position: 1,
      front: "Good morning",
      back: "Bom dia",
      example: "Good morning, everyone!",
    });
    expect("created_at" in parsed).toBe(false);
    expect("internal_notes" in parsed).toBe(false);

    const adminCard = AdminCardOutSchema.parse({
      id: CARD_ID,
      level: "A1",
      position: 1,
      status: "draft",
      flag: "ai_review",
      flag_note: "Check nuance",
      rank: 42,
      front: "actually",
      back: "na verdade",
      example: "Actually, I live here.",
      example_back: "Na verdade, eu moro aqui.",
      usage_note: "False friend.",
      part_of_speech: "adverb",
      source_id: "should-be-stripped",
    });
    expect("source_id" in adminCard).toBe(false);
    expect(adminCard.flag).toBe("ai_review");
  });

  it("validates languages, strictly increasing bands, and word imports", () => {
    expect(LanguageCodeSchema.safeParse("en-US").success).toBe(true);
    expect(LanguageCodeSchema.safeParse("es").success).toBe(true);
    expect(LanguageCodeSchema.safeParse("en_US").success).toBe(false);
    expect(LanguageCodeSchema.safeParse("../etc").success).toBe(false);

    expect(
      LanguageInSchema.safeParse({
        code: "es-MX",
        name: "Spanish (Mexico)",
        target: true,
        native: false,
      }).success,
    ).toBe(true);
    expect(
      LanguageInSchema.safeParse({
        code: "es-MX",
        name: "Spanish",
        target: true,
        native: false,
        extra: 1,
      }).success,
    ).toBe(false);

    expect(
      BandsMapSchema.safeParse({ A1: 500, A2: 1500, B1: 3000 }).success,
    ).toBe(true);
    expect(BandsMapSchema.safeParse({}).success).toBe(false);
    expect(BandsMapSchema.safeParse({ A1: 500, A2: 500 }).success).toBe(false);
    expect(BandsMapSchema.safeParse({ A1: 1000, A2: 500 }).success).toBe(false);
    expect(BandsMapSchema.safeParse({ A1: 0 }).success).toBe(false);

    expect(
      ImportInSchema.safeParse({
        source_name: "OpenSubtitles 2018",
        license: "CC-BY-SA-4.0",
        words: [
          { rank: 1, word: "hello" },
          { rank: 2, word: "नमस्ते" },
        ],
      }).success,
    ).toBe(true);
    expect(
      ImportInSchema.safeParse({
        source_name: "OpenSubtitles",
        license: "MIT",
        words: [],
      }).success,
    ).toBe(false);
    expect(
      ImportInSchema.safeParse({
        source_name: "OpenSubtitles",
        license: "MIT",
        words: [{ rank: 1, word: "drop {table}" }],
      }).success,
    ).toBe(false);
  });

  it("rejects over-long inputs, invalid enums, invalid uuids, and extra fields", () => {
    expect(
      CardInSchema.safeParse({
        front: "a".repeat(201),
        back: "Bom dia",
        example: "Good morning!",
        example_back: "Bom dia!",
      }).success,
    ).toBe(false);

    expect(
      CardInSchema.safeParse({
        front: "Good morning",
        back: "b".repeat(201),
        example: "Good morning!",
        example_back: "Bom dia!",
      }).success,
    ).toBe(false);

    expect(
      CardInSchema.safeParse({
        front: "Good morning",
        back: "Bom dia",
        example: "e".repeat(501),
        example_back: "Bom dia!",
      }).success,
    ).toBe(false);

    expect(
      CardInSchema.safeParse({
        front: "   ",
        back: "Bom dia",
        example: "Good morning!",
        example_back: "Bom dia!",
      }).success,
    ).toBe(false);

    expect(
      CardInSchema.safeParse({
        front: "Good morning",
        back: "Bom dia",
        example: "Good morning!",
        example_back: "Bom dia!",
        position: 1,
      }).success,
    ).toBe(false);

    expect(
      CardPatchInSchema.safeParse({
        example: "e".repeat(501),
      }).success,
    ).toBe(false);

    expect(
      CardPatchInSchema.safeParse({
        front: "  Hello  ",
        usage_note: null,
        part_of_speech: null,
      }),
    ).toEqual({
      success: true,
      data: {
        front: "Hello",
        usage_note: null,
        part_of_speech: null,
      },
    });

    for (const field of ["front", "back", "example", "example_back"] as const) {
      expect(
        CardPatchInSchema.safeParse({ [field]: null }).success,
      ).toBe(false);
    }

    expect(
      UpdateAdminCardInSchema.safeParse({
        card_id: "not-a-uuid",
        front: "Hello",
      }).success,
    ).toBe(false);

    expect(LanguageSchema.safeParse("pt-BR").success).toBe(false);
    expect(LevelSchema.safeParse("D1").success).toBe(false);
    expect(CardStatusSchema.safeParse("archived").success).toBe(false);
    expect(CardFlagSchema.safeParse("spam").success).toBe(false);

    expect(
      ReportCardInSchema.safeParse({
        card_id: CARD_ID,
      }).success,
    ).toBe(true);
    expect(
      ReportCardInSchema.safeParse({
        card_id: CARD_ID,
        reason: "free text not allowed",
      }).success,
    ).toBe(false);
    expect(
      ReportCardInSchema.safeParse({ card_id: "not-a-uuid" }).success,
    ).toBe(false);
    expect(ReportCardOutSchema.parse({ reported: true })).toEqual({
      reported: true,
    });
  });
});
