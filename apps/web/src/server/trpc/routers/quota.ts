import "server-only";
import { apiRequest } from "@/lib/api";
import { AudioQuotaOutSchema, QuotaVoidInputSchema } from "@/schema/quota";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

export const quotaRouter = createTRPCRouter({
  audio: protectedProcedure
    .input(QuotaVoidInputSchema)
    .output(AudioQuotaOutSchema)
    .query(async ({ ctx }) => {
      try {
        const { data } = await apiRequest("/quota/audio", AudioQuotaOutSchema, {
          method: "GET",
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),
});
