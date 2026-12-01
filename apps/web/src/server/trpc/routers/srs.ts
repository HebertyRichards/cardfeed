import "server-only";
import { apiRequest, apiRequestVoid } from "@/lib/api";
import {
  AddWordInSchema,
  DeleteWordInSchema,
  DeleteWordOutSchema,
  ReviewInSchema,
  ReviewOutSchema,
  StudyCardOutSchema,
  TodayInSchema,
  TodayOutSchema,
  WordsInSchema,
  WordsOutSchema,
} from "@/schema/srs";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

const AI_REQUEST_TIMEOUT_MS = 25_000;

export const srsRouter = createTRPCRouter({
  today: protectedProcedure
    .input(TodayInSchema)
    .output(TodayOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/srs/${input.language}/today`,
          TodayOutSchema,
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

  review: protectedProcedure
    .input(ReviewInSchema)
    .output(ReviewOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/srs/cards/${input.card_id}/review`,
          ReviewOutSchema,
          {
            method: "POST",
            body: { grade: input.grade },
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  words: protectedProcedure
    .input(WordsInSchema)
    .output(WordsOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/srs/${input.language}/words`,
          WordsOutSchema,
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

  addWord: protectedProcedure
    .input(AddWordInSchema)
    .output(StudyCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/srs/${input.language}/words`,
          StudyCardOutSchema,
          {
            method: "POST",
            body: { word: input.word },
            headers: ctx.apiHeaders,
            acceptStatuses: [201],
            timeoutMs: AI_REQUEST_TIMEOUT_MS,
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  deleteWord: protectedProcedure
    .input(DeleteWordInSchema)
    .output(DeleteWordOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await apiRequestVoid(`/srs/words/${input.card_id}`, {
          method: "DELETE",
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { deleted: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),
});
