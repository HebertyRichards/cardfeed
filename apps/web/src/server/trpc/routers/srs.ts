import "server-only";
import { apiRequest } from "@/lib/api";
import {
  ReviewInSchema,
  ReviewOutSchema,
  TodayInSchema,
  TodayOutSchema,
} from "@/schema/srs";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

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
});
