import "server-only";
import { apiRequest } from "@/lib/api";
import {
  AttemptOutSchema,
  ExamLanguageInSchema,
  ResultOutSchema,
  StatusOutSchema,
  SubmitAttemptInSchema,
} from "@/schema/exams";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

export const examsRouter = createTRPCRouter({
  status: protectedProcedure
    .input(ExamLanguageInSchema)
    .output(StatusOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/exams/${input.language}/status`,
          StatusOutSchema,
          {
            method: "GET",
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  start: protectedProcedure
    .input(ExamLanguageInSchema)
    .output(AttemptOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/exams/${input.language}/attempts`,
          AttemptOutSchema,
          {
            method: "POST",
            headers: ctx.apiHeaders,
            acceptStatuses: [201],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  submit: protectedProcedure
    .input(SubmitAttemptInSchema)
    .output(ResultOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/exams/attempts/${input.exam_attempt_id}/submission`,
          ResultOutSchema,
          {
            method: "POST",
            body: { answers: input.answers },
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),
});
