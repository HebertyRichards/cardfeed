import { z } from "zod";
import { LanguageSchema, LevelSchema } from "./curriculum";
import { DeckRegisterSchema } from "./decks";

export const ReviewGradeSchema = z.enum(["again", "good"]);
export type ReviewGrade = z.infer<typeof ReviewGradeSchema>;

export const CardSourceSchema = z.enum(["official", "personal"]);
export type CardSource = z.infer<typeof CardSourceSchema>;

export const StudyCardOutSchema = z.object({
  card_id: z.uuid(),
  source: CardSourceSchema,
  level: LevelSchema,
  front: z.string(),
  back: z.string(),
  example: z.string(),
  example_back: z.string(),
  usage_note: z.string().nullable(),
  audio_asset_id: z.uuid().nullable().optional(),
  example_audio_asset_id: z.uuid().nullable().optional(),
  register: DeckRegisterSchema.nullable().optional(),
});
export type StudyCardOut = z.infer<typeof StudyCardOutSchema>;

export const TodayInSchema = z.strictObject({
  language: LanguageSchema,
});
export type TodayIn = z.infer<typeof TodayInSchema>;

export const TodayOutSchema = z.object({
  date: z.iso.date(),
  level: LevelSchema,
  new_limit: z.number().int().nonnegative(),
  released_today: z.number().int().nonnegative(),
  new: z.array(StudyCardOutSchema),
  reviews: z.array(StudyCardOutSchema),
  reviews_total: z.number().int().nonnegative(),
  next_review_at: z.iso.datetime({ offset: true }).nullable(),
});
export type TodayOut = z.infer<typeof TodayOutSchema>;

export const ReviewInSchema = z.strictObject({
  card_id: z.uuid(),
  grade: ReviewGradeSchema,
});
export type ReviewIn = z.infer<typeof ReviewInSchema>;

export const ReviewOutSchema = z.object({
  card_id: z.uuid(),
  due_at: z.iso.datetime({ offset: true }),
});
export type ReviewOut = z.infer<typeof ReviewOutSchema>;

export const WordsInSchema = z.strictObject({
  language: LanguageSchema,
});
export type WordsIn = z.infer<typeof WordsInSchema>;

export const WordsOutSchema = z.object({
  words: z.array(StudyCardOutSchema),
});
export type WordsOut = z.infer<typeof WordsOutSchema>;

export const AddWordInSchema = z.strictObject({
  language: LanguageSchema,
  word: z.string().trim().min(1).max(40),
});
export type AddWordIn = z.infer<typeof AddWordInSchema>;

export const DeleteWordInSchema = z.strictObject({
  card_id: z.uuid(),
});
export type DeleteWordIn = z.infer<typeof DeleteWordInSchema>;

export const DeleteWordOutSchema = z.object({
  deleted: z.literal(true),
});
export type DeleteWordOut = z.infer<typeof DeleteWordOutSchema>;
