import { describe, expect, it } from "vitest";
import {
  AddDeckCardInSchema,
  CreateDeckInSchema,
  DECK_LIMITS,
  DeckCardOutSchema,
  DeckOutSchema,
  PublicCardsOutSchema,
  PublicDecksInSchema,
  PublicDecksOutSchema,
  PublishDeckOutSchema,
  UpdateDeckCardInSchema,
  UpdateDeckInSchema,
  VarietySchema,
} from "./decks";

const DECK_ID = "11111111-1111-4111-8111-111111111111";
const CARD_ID = "22222222-2222-4222-8222-222222222222";

describe("decks schemas", () => {
  it("enforces BR-016 deck limits and strict input fields", () => {
    expect(
      CreateDeckInSchema.parse({
        language: "en-US",
        title: "  Everyday slang  ",
        description: "  Phrases from podcasts  ",
      }),
    ).toEqual({
      language: "en-US",
      title: "Everyday slang",
      description: "Phrases from podcasts",
    });

    expect(
      CreateDeckInSchema.safeParse({
        language: "en-US",
        title: "",
      }).success,
    ).toBe(false);

    expect(
      CreateDeckInSchema.safeParse({
        language: "en-US",
        title: "a".repeat(DECK_LIMITS.title + 1),
      }).success,
    ).toBe(false);

    expect(
      CreateDeckInSchema.safeParse({
        language: "en-US",
        title: "Valid",
        description: "d".repeat(DECK_LIMITS.description + 1),
      }).success,
    ).toBe(false);

    expect(
      CreateDeckInSchema.safeParse({
        language: "en-US",
        title: "Valid",
        visibility: "public",
      }).success,
    ).toBe(false);

    expect(
      UpdateDeckInSchema.safeParse({
        deck_id: DECK_ID,
        title: "Updated title",
        description: null,
        active: false,
      }).success,
    ).toBe(true);

    expect(
      UpdateDeckInSchema.safeParse({
        deck_id: DECK_ID,
        public_state: "listed",
      }).success,
    ).toBe(false);
  });

  it("enforces required register, variety pattern, and BR-016 card length limits", () => {
    expect(VarietySchema.safeParse("en-US").success).toBe(true);
    expect(VarietySchema.safeParse("en-GB").success).toBe(true);
    expect(VarietySchema.safeParse("pt-BR").success).toBe(true);
    expect(VarietySchema.safeParse("english").success).toBe(false);
    expect(VarietySchema.safeParse("en-us").success).toBe(false);

    const validCard = {
      deck_id: DECK_ID,
      front: "gonna",
      back: "vai / indo",
      example: "I'm gonna grab a coffee.",
      example_back: "Eu vou pegar um café.",
      usage_note: "Contração informal de going to.",
      register: "informal" as const,
      variety: "en-US",
    };

    expect(AddDeckCardInSchema.safeParse(validCard).success).toBe(true);

    expect(
      AddDeckCardInSchema.safeParse({
        deck_id: validCard.deck_id,
        front: validCard.front,
        back: validCard.back,
        example: validCard.example,
        example_back: validCard.example_back,
        usage_note: validCard.usage_note,
        variety: validCard.variety,
      }).success,
    ).toBe(false);

    expect(
      AddDeckCardInSchema.safeParse({
        deck_id: validCard.deck_id,
        front: validCard.front,
        back: validCard.back,
        example: validCard.example,
        example_back: validCard.example_back,
        usage_note: validCard.usage_note,
        register: validCard.register,
      }).success,
    ).toBe(false);

    expect(
      AddDeckCardInSchema.safeParse({
        ...validCard,
        front: "x".repeat(DECK_LIMITS.front + 1),
      }).success,
    ).toBe(false);

    expect(
      AddDeckCardInSchema.safeParse({
        ...validCard,
        back: "x".repeat(DECK_LIMITS.back + 1),
      }).success,
    ).toBe(false);

    expect(
      AddDeckCardInSchema.safeParse({
        ...validCard,
        example: "x".repeat(DECK_LIMITS.example + 1),
      }).success,
    ).toBe(false);

    expect(
      AddDeckCardInSchema.safeParse({
        ...validCard,
        example_back: "x".repeat(DECK_LIMITS.exampleBack + 1),
      }).success,
    ).toBe(false);

    expect(
      AddDeckCardInSchema.safeParse({
        ...validCard,
        usage_note: "x".repeat(DECK_LIMITS.usageNote + 1),
      }).success,
    ).toBe(false);

    expect(
      AddDeckCardInSchema.safeParse({
        ...validCard,
        review_verdict: "ok",
      }).success,
    ).toBe(false);

    expect(
      UpdateDeckCardInSchema.safeParse({
        card_id: CARD_ID,
        front: "gonna",
        register: "slang",
        variety: "en-GB",
      }).success,
    ).toBe(true);
  });

  it("strips extra server fields from deck, card, publish, and public search outputs", () => {
    const deck = DeckOutSchema.parse({
      deck_id: DECK_ID,
      language: "en-US",
      kind: "custom",
      title: "Street English",
      description: "Informal expressions",
      active: true,
      card_count: 3,
      created_at: "2026-12-01T12:00:00Z",
      visibility: "public",
      public_state: "blocked",
      block_category: "harassment",
      appealed: false,
      owner_id: "strip-owner-id",
      moderation_score: 0.98,
    });
    expect("owner_id" in deck).toBe(false);
    expect("moderation_score" in deck).toBe(false);

    const card = DeckCardOutSchema.parse({
      card_id: CARD_ID,
      deck_id: DECK_ID,
      position: 1,
      front: "gonna",
      back: "vou",
      example: "I'm gonna head out soon.",
      example_back: "Eu vou sair logo.",
      usage_note: null,
      register: "informal",
      variety: "en-US",
      public_state: "flagged",
      block_category: null,
      appealed: false,
      review_verdict: "unsure",
      review_register: "slang",
      review_suggestion: "Try adding context.",
      review_reason: "Borderline slang.",
      review_disputed: false,
      owner_id: "strip-me",
    });
    expect("owner_id" in card).toBe(false);
    expect(card.review_verdict).toBe("unsure");

    const published = PublishDeckOutSchema.parse({
      deck,
      listed: 2,
      pending: 1,
      flagged: 1,
      blocked: 0,
      internal_batch: 25,
    });
    expect("internal_batch" in published).toBe(false);

    expect(
      PublicDecksInSchema.safeParse({
        language: "en-US",
        q: "a".repeat(DECK_LIMITS.searchQuery + 1),
      }).success,
    ).toBe(false);

    const publicDecks = PublicDecksOutSchema.parse({
      decks: [
        {
          deck_id: DECK_ID,
          language: "en-US",
          title: "Street English",
          description: null,
          card_count: 2,
          author_id: "must-never-leak",
        },
      ],
    });
    expect("author_id" in publicDecks.decks[0]!).toBe(false);

    const publicCards = PublicCardsOutSchema.parse({
      deck: {
        deck_id: DECK_ID,
        language: "en-US",
        title: "Street English",
        description: null,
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
          owner_id: "strip-me",
        },
      ],
    });
    expect("owner_id" in publicCards.cards[0]!).toBe(false);
  });
});
