import { z } from "zod";

export const LanguageSchema = z.enum(["en-US"]);
export type Language = z.infer<typeof LanguageSchema>;

export const LanguageCodeSchema = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/);
export type LanguageCode = z.infer<typeof LanguageCodeSchema>;

export const LevelSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);
export type Level = z.infer<typeof LevelSchema>;

export const CEFR_LEVELS: readonly Level[] = LevelSchema.options;

export const CardStatusSchema = z.enum([
  "pending",
  "draft",
  "published",
  "dropped",
]);
export type CardStatus = z.infer<typeof CardStatusSchema>;

export const CardFlagSchema = z.enum([
  "check",
  "ai_review",
  "inflected",
  "sample",
  "reported",
]);
export type CardFlag = z.infer<typeof CardFlagSchema>;

// Matches Rust regex `\w` used by Pydantic v2's `^[\w' -]+$` (includes Unicode combining marks).
export const WordTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[\p{Alphabetic}\p{M}\p{Nd}\p{Pc}\p{Join_Control}' -]+$/u);
export type WordText = z.infer<typeof WordTextSchema>;

export const LanguageInSchema = z.strictObject({
  code: LanguageCodeSchema,
  name: z.string().trim().min(1).max(64),
  target: z.boolean(),
  native: z.boolean(),
});
export type LanguageIn = z.infer<typeof LanguageInSchema>;

export const LanguageOutSchema = z.object({
  code: z.string(),
  name: z.string(),
  target: z.boolean(),
  native: z.boolean(),
});
export type LanguageOut = z.infer<typeof LanguageOutSchema>;

export const LanguageListApiSchema = z.array(LanguageOutSchema);
export type LanguageListApi = z.infer<typeof LanguageListApiSchema>;

export const LanguagesOutSchema = z.object({
  languages: LanguageListApiSchema,
});
export type LanguagesOut = z.infer<typeof LanguagesOutSchema>;

function areBandsIncreasing(bands: Partial<Record<Level, number>>): boolean {
  const ranks: number[] = [];
  for (const level of CEFR_LEVELS) {
    const rank = bands[level];
    if (rank !== undefined) {
      ranks.push(rank);
    }
  }
  if (ranks.length === 0 || ranks[0]! < 1) {
    return false;
  }
  for (let i = 1; i < ranks.length; i += 1) {
    if (ranks[i - 1]! >= ranks[i]!) {
      return false;
    }
  }
  return true;
}

export const BandsMapSchema = z
  .strictObject({
    A1: z.number().int().min(1).max(1_000_000).optional(),
    A2: z.number().int().min(1).max(1_000_000).optional(),
    B1: z.number().int().min(1).max(1_000_000).optional(),
    B2: z.number().int().min(1).max(1_000_000).optional(),
    C1: z.number().int().min(1).max(1_000_000).optional(),
    C2: z.number().int().min(1).max(1_000_000).optional(),
  })
  .refine(areBandsIncreasing, {
    message: "Band ranks must be positive and strictly increase from A1 to C2",
  });
export type BandsMap = z.infer<typeof BandsMapSchema>;

export const BandsInSchema = z.strictObject({
  bands: BandsMapSchema,
});
export type BandsIn = z.infer<typeof BandsInSchema>;

export const GetBandsInSchema = z.strictObject({
  language: LanguageCodeSchema,
});
export type GetBandsIn = z.infer<typeof GetBandsInSchema>;

export const SetBandsInSchema = z.strictObject({
  language: LanguageCodeSchema,
  bands: BandsMapSchema,
});
export type SetBandsIn = z.infer<typeof SetBandsInSchema>;

export const BandsApiOutSchema = z.object({
  A1: z.number().int().positive().optional(),
  A2: z.number().int().positive().optional(),
  B1: z.number().int().positive().optional(),
  B2: z.number().int().positive().optional(),
  C1: z.number().int().positive().optional(),
  C2: z.number().int().positive().optional(),
});
export type BandsApiOut = z.infer<typeof BandsApiOutSchema>;

export const SetBandsOutSchema = z.object({
  bands: BandsApiOutSchema,
});
export type SetBandsOut = z.infer<typeof SetBandsOutSchema>;

export const ImportWordInSchema = z.strictObject({
  rank: z.number().int().min(1).max(1_000_000),
  word: WordTextSchema,
});
export type ImportWordIn = z.infer<typeof ImportWordInSchema>;

export const ImportInSchema = z.strictObject({
  source_name: z.string().trim().min(1).max(200),
  license: z.string().trim().min(1).max(100),
  words: z.array(ImportWordInSchema).min(1).max(5000),
});
export type ImportIn = z.infer<typeof ImportInSchema>;

export const ImportWordsRequestSchema = ImportInSchema.extend({
  language: LanguageCodeSchema,
});
export type ImportWordsRequest = z.infer<typeof ImportWordsRequestSchema>;

export const ImportOutSchema = z.object({
  added: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
});
export type ImportOut = z.infer<typeof ImportOutSchema>;

export const FillDraftsInSchema = z.strictObject({
  language: LanguageCodeSchema,
  native: LanguageCodeSchema.optional(),
});
export type FillDraftsIn = z.infer<typeof FillDraftsInSchema>;

export const FillOutSchema = z.object({
  filled: z.number().int().nonnegative(),
  flagged: z.number().int().nonnegative(),
  pending: z.number().int().nonnegative(),
});
export type FillOut = z.infer<typeof FillOutSchema>;

export const PublishOutSchema = z.object({
  published: z.number().int().nonnegative(),
  flagged: z.number().int().nonnegative(),
});
export type PublishOut = z.infer<typeof PublishOutSchema>;

export const CardInSchema = z.strictObject({
  front: z.string().trim().min(1).max(200),
  back: z.string().trim().min(1).max(200),
  example: z.string().trim().min(1).max(500),
  example_back: z.string().trim().min(1).max(500),
  usage_note: z.string().trim().min(1).max(300).nullable().optional(),
  part_of_speech: z.string().trim().min(1).max(32).nullable().optional(),
});
export type CardIn = z.infer<typeof CardInSchema>;

export const CreateAdminCardInSchema = CardInSchema.extend({
  language: LanguageCodeSchema,
  level: LevelSchema,
  native: LanguageCodeSchema.optional(),
});
export type CreateAdminCardIn = z.infer<typeof CreateAdminCardInSchema>;

export const CardPatchInSchema = z.strictObject({
  front: z.string().trim().min(1).max(200).optional(),
  back: z.string().trim().min(1).max(200).optional(),
  example: z.string().trim().min(1).max(500).optional(),
  example_back: z.string().trim().min(1).max(500).optional(),
  usage_note: z.string().trim().min(1).max(300).nullable().optional(),
  part_of_speech: z.string().trim().min(1).max(32).nullable().optional(),
});
export type CardPatchIn = z.infer<typeof CardPatchInSchema>;

export const UpdateAdminCardInSchema = CardPatchInSchema.extend({
  card_id: z.uuid(),
  native: LanguageCodeSchema.optional(),
});
export type UpdateAdminCardIn = z.infer<typeof UpdateAdminCardInSchema>;

export const CardSchema = z.object({
  id: z.uuid(),
  language: LanguageSchema,
  level: LevelSchema,
  position: z.number().int().nonnegative(),
  front: z.string(),
  back: z.string(),
  example: z.string(),
});
export type Card = z.infer<typeof CardSchema>;

export const AdminCardOutSchema = z.object({
  id: z.uuid(),
  level: LevelSchema,
  position: z.number().int().nonnegative(),
  status: CardStatusSchema,
  flag: CardFlagSchema.nullable(),
  flag_note: z.string().nullable(),
  rank: z.number().int().nullable(),
  front: z.string(),
  back: z.string().nullable(),
  example: z.string().nullable(),
  example_back: z.string().nullable(),
  usage_note: z.string().nullable(),
  part_of_speech: z.string().nullable(),
});
export type AdminCardOut = z.infer<typeof AdminCardOutSchema>;

export const ListAdminCardsInSchema = z.strictObject({
  language: LanguageCodeSchema,
  level: LevelSchema,
  status: CardStatusSchema.optional(),
  flagged: z.boolean().optional(),
  native: LanguageCodeSchema.optional(),
});
export type ListAdminCardsIn = z.infer<typeof ListAdminCardsInSchema>;

export const AdminCardListApiSchema = z.array(AdminCardOutSchema);
export type AdminCardListApi = z.infer<typeof AdminCardListApiSchema>;

export const AdminCardsOutSchema = z.object({
  cards: AdminCardListApiSchema,
});
export type AdminCardsOut = z.infer<typeof AdminCardsOutSchema>;

export const PublishCardInSchema = z.strictObject({
  card_id: z.uuid(),
  native: LanguageCodeSchema.optional(),
});
export type PublishCardIn = z.infer<typeof PublishCardInSchema>;

export const DropCardInSchema = z.strictObject({
  card_id: z.uuid(),
});
export type DropCardIn = z.infer<typeof DropCardInSchema>;

export const PublishLevelInSchema = z.strictObject({
  language: LanguageCodeSchema,
  level: LevelSchema,
  native: LanguageCodeSchema.optional(),
});
export type PublishLevelIn = z.infer<typeof PublishLevelInSchema>;

export const CurriculumVoidInputSchema = z.void();
export type CurriculumVoidInput = z.infer<typeof CurriculumVoidInputSchema>;

export const ReportCardInSchema = z.strictObject({
  card_id: z.uuid(),
});
export type ReportCardIn = z.infer<typeof ReportCardInSchema>;

export const ReportCardOutSchema = z.object({
  reported: z.literal(true),
});
export type ReportCardOut = z.infer<typeof ReportCardOutSchema>;
