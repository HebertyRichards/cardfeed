import { z } from "zod";
import { LanguageSchema, LevelSchema } from "./curriculum";

export const ReviewGradeSchema = z.enum(["again", "good"]);
export type ReviewGrade = z.infer<typeof ReviewGradeSchema>;

export const StudyCardOutSchema = z.object({
  card_id: z.uuid(),
  level: LevelSchema,
  front: z.string(),
  back: z.string(),
  example: z.string(),
  example_back: z.string(),
  usage_note: z.string().nullable(),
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
