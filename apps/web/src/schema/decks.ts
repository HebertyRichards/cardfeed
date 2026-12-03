import { z } from "zod";
import { LanguageCodeSchema } from "./curriculum";

export const DECK_LIMITS = {
  title: 80,
  description: 300,
  front: 80,
  back: 200,
  example: 500,
  exampleBack: 500,
  usageNote: 300,
  cardsPerDeck: 200,
  searchQuery: 80,
} as const;

export const DeckKindSchema = z.enum(["words", "custom"]);
export type DeckKind = z.infer<typeof DeckKindSchema>;

export const DeckRegisterSchema = z.enum([
  "formal",
  "neutral",
  "informal",
  "slang",
  "vulgar",
]);
export type DeckRegister = z.infer<typeof DeckRegisterSchema>;

export const DECK_REGISTERS: readonly DeckRegister[] =
  DeckRegisterSchema.options;

export const DeckVerdictSchema = z.enum(["ok", "likely_error", "unsure"]);
export type DeckVerdict = z.infer<typeof DeckVerdictSchema>;

export const DeckVisibilitySchema = z.enum(["private", "public"]);
export type DeckVisibility = z.infer<typeof DeckVisibilitySchema>;

export const DeckPublicStateSchema = z.enum([
  "pending",
  "listed",
  "flagged",
  "blocked",
]);
export type DeckPublicState = z.infer<typeof DeckPublicStateSchema>;

export const ModerationCategorySchema = z.enum([
  "hate",
  "harassment",
  "threat",
  "sexual",
  "personal_data",
  "spam",
  "other",
]);
export type ModerationCategory = z.infer<typeof ModerationCategorySchema>;

export const MODERATION_CATEGORIES: readonly ModerationCategory[] =
  ModerationCategorySchema.options;

export const VarietySchema = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}-[A-Z]{2}$/);
export type Variety = z.infer<typeof VarietySchema>;

export const ListDecksInSchema = z.strictObject({
  language: LanguageCodeSchema,
});
export type ListDecksIn = z.infer<typeof ListDecksInSchema>;

export const CreateDeckInSchema = z.strictObject({
  language: LanguageCodeSchema,
  title: z.string().trim().min(1).max(DECK_LIMITS.title),
  description: z.string().trim().max(DECK_LIMITS.description).nullable().optional(),
});
export type CreateDeckIn = z.infer<typeof CreateDeckInSchema>;

export const UpdateDeckInSchema = z.strictObject({
  deck_id: z.uuid(),
  title: z.string().trim().min(1).max(DECK_LIMITS.title).optional(),
  description: z.string().trim().max(DECK_LIMITS.description).nullable().optional(),
  active: z.boolean().optional(),
});
export type UpdateDeckIn = z.infer<typeof UpdateDeckInSchema>;

export const DeckIdInSchema = z.strictObject({
  deck_id: z.uuid(),
});
export type DeckIdIn = z.infer<typeof DeckIdInSchema>;

export const DeckOutSchema = z.object({
  deck_id: z.uuid(),
  language: LanguageCodeSchema,
  kind: DeckKindSchema,
  title: z.string(),
  description: z.string().nullable(),
  active: z.boolean(),
  card_count: z.number().int().nonnegative(),
  created_at: z.iso.datetime({ offset: true }),
  visibility: DeckVisibilitySchema,
  public_state: DeckPublicStateSchema.nullable(),
  block_category: z.string().max(32).nullable(),
  appealed: z.boolean(),
});
export type DeckOut = z.infer<typeof DeckOutSchema>;

export const DecksOutSchema = z.object({
  decks: z.array(DeckOutSchema),
});
export type DecksOut = z.infer<typeof DecksOutSchema>;

export const DeleteDeckOutSchema = z.object({
  deleted: z.literal(true),
});
export type DeleteDeckOut = z.infer<typeof DeleteDeckOutSchema>;

export const AddDeckCardInSchema = z.strictObject({
  deck_id: z.uuid(),
  front: z.string().trim().min(1).max(DECK_LIMITS.front),
  back: z.string().trim().min(1).max(DECK_LIMITS.back),
  example: z.string().trim().min(1).max(DECK_LIMITS.example),
  example_back: z.string().trim().min(1).max(DECK_LIMITS.exampleBack),
  usage_note: z.string().trim().max(DECK_LIMITS.usageNote).nullable().optional(),
  register: DeckRegisterSchema,
  variety: VarietySchema,
});
export type AddDeckCardIn = z.infer<typeof AddDeckCardInSchema>;

export const UpdateDeckCardInSchema = z.strictObject({
  card_id: z.uuid(),
  front: z.string().trim().min(1).max(DECK_LIMITS.front).optional(),
  back: z.string().trim().min(1).max(DECK_LIMITS.back).optional(),
  example: z.string().trim().min(1).max(DECK_LIMITS.example).optional(),
  example_back: z.string().trim().min(1).max(DECK_LIMITS.exampleBack).optional(),
  usage_note: z.string().trim().max(DECK_LIMITS.usageNote).nullable().optional(),
  register: DeckRegisterSchema.optional(),
  variety: VarietySchema.optional(),
});
export type UpdateDeckCardIn = z.infer<typeof UpdateDeckCardInSchema>;

export const DeckCardIdInSchema = z.strictObject({
  card_id: z.uuid(),
});
export type DeckCardIdIn = z.infer<typeof DeckCardIdInSchema>;

export const DeckCardOutSchema = z.object({
  card_id: z.uuid(),
  deck_id: z.uuid(),
  position: z.number().int().nonnegative(),
  front: z.string(),
  back: z.string(),
  example: z.string(),
  example_back: z.string(),
  usage_note: z.string().nullable(),
  register: DeckRegisterSchema,
  variety: z.string().nullable(),
  public_state: DeckPublicStateSchema.nullable().default(null),
  block_category: z.string().max(32).nullable().default(null),
  appealed: z.boolean().default(false),
  review_verdict: DeckVerdictSchema.nullable().default(null),
  review_register: DeckRegisterSchema.nullable().default(null),
  review_suggestion: z.string().nullable().default(null),
  review_reason: z.string().nullable().default(null),
  review_disputed: z.boolean().default(false),
});
export type DeckCardOut = z.infer<typeof DeckCardOutSchema>;

export const DeckCardsOutSchema = z.object({
  cards: z.array(DeckCardOutSchema),
});
export type DeckCardsOut = z.infer<typeof DeckCardsOutSchema>;

export const DeleteDeckCardOutSchema = z.object({
  deleted: z.literal(true),
});
export type DeleteDeckCardOut = z.infer<typeof DeleteDeckCardOutSchema>;

export const PublishDeckOutSchema = z.object({
  deck: DeckOutSchema,
  listed: z.number().int().nonnegative(),
  pending: z.number().int().nonnegative(),
  flagged: z.number().int().nonnegative(),
  blocked: z.number().int().nonnegative(),
});
export type PublishDeckOut = z.infer<typeof PublishDeckOutSchema>;

export const AppealOutSchema = z.object({
  appealed: z.literal(true),
});
export type AppealOut = z.infer<typeof AppealOutSchema>;

export const PublicDecksInSchema = z.strictObject({
  language: LanguageCodeSchema,
  q: z.string().trim().max(DECK_LIMITS.searchQuery).optional(),
});
export type PublicDecksIn = z.infer<typeof PublicDecksInSchema>;

export const PublicDeckOutSchema = z.object({
  deck_id: z.uuid(),
  language: LanguageCodeSchema,
  title: z.string(),
  description: z.string().nullable(),
  card_count: z.number().int().nonnegative(),
});
export type PublicDeckOut = z.infer<typeof PublicDeckOutSchema>;

export const PublicDecksOutSchema = z.object({
  decks: z.array(PublicDeckOutSchema),
});
export type PublicDecksOut = z.infer<typeof PublicDecksOutSchema>;

export const PublicCardOutSchema = z.object({
  front: z.string(),
  back: z.string(),
  example: z.string(),
  example_back: z.string(),
  usage_note: z.string().nullable(),
  register: DeckRegisterSchema,
  variety: z.string().nullable(),
});
export type PublicCardOut = z.infer<typeof PublicCardOutSchema>;

export const PublicCardsOutSchema = z.object({
  deck: PublicDeckOutSchema,
  cards: z.array(PublicCardOutSchema),
});
export type PublicCardsOut = z.infer<typeof PublicCardsOutSchema>;
