import { describe, expect, it } from "vitest";
import {
  AttemptOutSchema,
  ExamLanguageInSchema,
  ResultOutSchema,
  StatusOutSchema,
  SubmitAttemptInSchema,
  SubmitInSchema,
} from "./exams";

const ATTEMPT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CARD_ID = "11111111-1111-4111-8111-111111111111";

describe("exam schemas", () => {
  it("parses StatusOut and strips unexpected fields", () => {
    const parsed = StatusOutSchema.parse({
      level: "A1",
      next_level: "A2",
      unlocked: false,
      cards_total: 20,
      cards_reviewed: 12,
      retry_at: null,
      open_attempt_id: null,
      internal_debug: "strip-me",
    });

    expect(parsed).toEqual({
      level: "A1",
      next_level: "A2",
      unlocked: false,
      cards_total: 20,
      cards_reviewed: 12,
      retry_at: null,
      open_attempt_id: null,
    });
    expect("internal_debug" in parsed).toBe(false);
  });

  it("parses AttemptOut and strips answer keys or extra question metadata", () => {
    const parsed = AttemptOutSchema.parse({
      exam_attempt_id: ATTEMPT_ID,
      level: "A1",
      expires_at: "2026-12-01T15:30:00Z",
      secret: "strip-me",
      questions: [
        {
          question_id: 0,
          kind: "meaning",
          prompt: "Good morning",
          options: ["Boa noite", "Bom dia"],
          answer: 1,
          card_id: CARD_ID,
        },
      ],
    });

    expect(parsed).toEqual({
      exam_attempt_id: ATTEMPT_ID,
      level: "A1",
      expires_at: "2026-12-01T15:30:00Z",
      questions: [
        {
          question_id: 0,
          kind: "meaning",
          prompt: "Good morning",
          options: ["Boa noite", "Bom dia"],
        },
      ],
    });
    expect("secret" in parsed).toBe(false);
    expect("answer" in parsed.questions[0]!).toBe(false);
    expect("card_id" in parsed.questions[0]!).toBe(false);
  });

  it("rejects extra fields, duplicate question_ids, and out-of-range indexes on submit", () => {
    expect(
      SubmitAttemptInSchema.safeParse({
        exam_attempt_id: ATTEMPT_ID,
        answers: [
          { question_id: 0, option: 1 },
          { question_id: 1, option: 2 },
        ],
      }).success,
    ).toBe(true);

    expect(
      SubmitAttemptInSchema.safeParse({
        exam_attempt_id: ATTEMPT_ID,
        answers: [],
      }).success,
    ).toBe(true);

    expect(
      SubmitAttemptInSchema.safeParse({
        exam_attempt_id: ATTEMPT_ID,
        answers: [{ question_id: 0, option: 1 }],
        score_percent: 100,
      }).success,
    ).toBe(false);

    expect(
      SubmitInSchema.safeParse({
        answers: [
          { question_id: 0, option: 1 },
          { question_id: 0, option: 2 },
        ],
      }).success,
    ).toBe(false);

    expect(
      SubmitInSchema.safeParse({
        answers: [{ question_id: 100, option: 0 }],
      }).success,
    ).toBe(false);

    expect(
      SubmitInSchema.safeParse({
        answers: [{ question_id: 0, option: 10 }],
      }).success,
    ).toBe(false);

    expect(
      ExamLanguageInSchema.safeParse({
        language: "../admin",
      }).success,
    ).toBe(false);
  });

  it("parses ResultOut and strips unexpected fields", () => {
    const parsed = ResultOutSchema.parse({
      score_percent: 65.5,
      passed: false,
      level: "A1",
      cards_to_review: [
        { card_id: CARD_ID, front: "Good morning", back: "strip-me" },
      ],
      retry_at: "2026-12-02T03:00:00Z",
      answer_key: [0, 1, 2],
    });

    expect(parsed).toEqual({
      score_percent: 65.5,
      passed: false,
      level: "A1",
      cards_to_review: [{ card_id: CARD_ID, front: "Good morning" }],
      retry_at: "2026-12-02T03:00:00Z",
    });
    expect("answer_key" in parsed).toBe(false);
    expect("back" in parsed.cards_to_review[0]!).toBe(false);
  });
});
