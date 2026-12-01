import { describe, expect, it } from "vitest";
import {
  CardInSchema,
  CardPatchInSchema,
  CardSchema,
  LanguageSchema,
  LevelSchema,
  ReportCardInSchema,
  ReportCardOutSchema,
} from "./curriculum";

describe("curriculum schemas", () => {
  it("strips extra fields from API CardOut responses", () => {
    const parsed = CardSchema.parse({
      id: "550e8400-e29b-41d4-a716-446655440000",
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
      id: "550e8400-e29b-41d4-a716-446655440000",
      language: "en-US",
      level: "A1",
      position: 1,
      front: "Good morning",
      back: "Bom dia",
      example: "Good morning, everyone!",
    });
    expect("created_at" in parsed).toBe(false);
    expect("internal_notes" in parsed).toBe(false);
  });

  it("rejects over-long inputs, invalid enums, and extra fields", () => {
    expect(
      CardInSchema.safeParse({
        front: "a".repeat(201),
        back: "Bom dia",
        example: "Good morning!",
      }).success,
    ).toBe(false);

    expect(
      CardInSchema.safeParse({
        front: "Good morning",
        back: "b".repeat(201),
        example: "Good morning!",
      }).success,
    ).toBe(false);

    expect(
      CardInSchema.safeParse({
        front: "Good morning",
        back: "Bom dia",
        example: "e".repeat(501),
      }).success,
    ).toBe(false);

    expect(
      CardInSchema.safeParse({
        front: "   ",
        back: "Bom dia",
        example: "Good morning!",
      }).success,
    ).toBe(false);

    expect(
      CardInSchema.safeParse({
        front: "Good morning",
        back: "Bom dia",
        example: "Good morning!",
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
        back: null,
      }),
    ).toEqual({
      success: true,
      data: {
        front: "Hello",
        back: null,
      },
    });

    expect(LanguageSchema.safeParse("pt-BR").success).toBe(false);
    expect(LevelSchema.safeParse("D1").success).toBe(false);

    expect(
      ReportCardInSchema.safeParse({
        card_id: "550e8400-e29b-41d4-a716-446655440000",
      }).success,
    ).toBe(true);
    expect(
      ReportCardInSchema.safeParse({
        card_id: "550e8400-e29b-41d4-a716-446655440000",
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
