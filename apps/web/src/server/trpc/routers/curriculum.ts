import "server-only";
import { apiRequestVoid } from "@/lib/api";
import { ReportCardInSchema, ReportCardOutSchema } from "@/schema/curriculum";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

export const curriculumRouter = createTRPCRouter({
  report: protectedProcedure
    .input(ReportCardInSchema)
    .output(ReportCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await apiRequestVoid(`/curriculum/cards/${input.card_id}/report`, {
          method: "POST",
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { reported: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),
});
