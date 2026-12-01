import { z } from "zod";

export const LanguageSchema = z.enum(["en-US"]);
export type Language = z.infer<typeof LanguageSchema>;

export const LevelSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);
export type Level = z.infer<typeof LevelSchema>;

export const CardInSchema = z.strictObject({
  front: z.string().trim().min(1).max(200),
  back: z.string().trim().min(1).max(200),
  example: z.string().trim().min(1).max(500),
});
export type CardIn = z.infer<typeof CardInSchema>;

export const CardPatchInSchema = z.strictObject({
  front: z.string().trim().min(1).max(200).nullable().optional(),
  back: z.string().trim().min(1).max(200).nullable().optional(),
  example: z.string().trim().min(1).max(500).nullable().optional(),
});
export type CardPatchIn = z.infer<typeof CardPatchInSchema>;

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

export const ReportCardInSchema = z.strictObject({
  card_id: z.uuid(),
});
export type ReportCardIn = z.infer<typeof ReportCardInSchema>;

export const ReportCardOutSchema = z.object({
  reported: z.literal(true),
});
export type ReportCardOut = z.infer<typeof ReportCardOutSchema>;
