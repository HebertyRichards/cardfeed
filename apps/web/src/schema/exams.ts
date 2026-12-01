import { z } from "zod";
import { LanguageSchema, LevelSchema } from "./curriculum";

export const QuestionKindSchema = z.enum(["meaning", "reverse", "cloze"]);
export type QuestionKind = z.infer<typeof QuestionKindSchema>;

export const ExamLanguageInSchema = z.strictObject({
  language: LanguageSchema,
});
export type ExamLanguageIn = z.infer<typeof ExamLanguageInSchema>;

export const StatusOutSchema = z.object({
  level: LevelSchema,
  next_level: LevelSchema.nullable(),
  unlocked: z.boolean(),
  cards_total: z.number().int().nonnegative(),
  cards_reviewed: z.number().int().nonnegative(),
  retry_at: z.iso.datetime({ offset: true }).nullable(),
  open_attempt_id: z.uuid().nullable(),
});
export type StatusOut = z.infer<typeof StatusOutSchema>;

export const QuestionOutSchema = z.object({
  question_id: z.number().int().min(0).max(99),
  kind: QuestionKindSchema,
  prompt: z.string(),
  options: z.array(z.string()),
});
export type QuestionOut = z.infer<typeof QuestionOutSchema>;

export const AttemptOutSchema = z.object({
  exam_attempt_id: z.uuid(),
  level: LevelSchema,
  expires_at: z.iso.datetime({ offset: true }),
  questions: z.array(QuestionOutSchema),
});
export type AttemptOut = z.infer<typeof AttemptOutSchema>;

export const AnswerInSchema = z.strictObject({
  question_id: z.number().int().min(0).max(99),
  option: z.number().int().min(0).max(9),
});
export type AnswerIn = z.infer<typeof AnswerInSchema>;

const UniqueAnswersSchema = z
  .array(AnswerInSchema)
  .max(100)
  .refine(
    (answers) =>
      new Set(answers.map((answer) => answer.question_id)).size ===
      answers.length,
    "one answer per question",
  );

export const SubmitInSchema = z.strictObject({
  answers: UniqueAnswersSchema,
});
export type SubmitIn = z.infer<typeof SubmitInSchema>;

export const SubmitAttemptInSchema = z.strictObject({
  exam_attempt_id: z.uuid(),
  answers: UniqueAnswersSchema,
});
export type SubmitAttemptIn = z.infer<typeof SubmitAttemptInSchema>;

export const ReviewCardOutSchema = z.object({
  card_id: z.uuid(),
  front: z.string(),
});
export type ReviewCardOut = z.infer<typeof ReviewCardOutSchema>;

export const ResultOutSchema = z.object({
  score_percent: z.number().min(0).max(100),
  passed: z.boolean(),
  level: LevelSchema,
  cards_to_review: z.array(ReviewCardOutSchema),
  retry_at: z.iso.datetime({ offset: true }).nullable(),
});
export type ResultOut = z.infer<typeof ResultOutSchema>;
