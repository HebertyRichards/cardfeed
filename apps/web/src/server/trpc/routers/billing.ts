import "server-only";
import { apiRequest } from "@/lib/api";
import {
  BillingVoidInputSchema,
  PauseInSchema,
  PauseStatusOutSchema,
} from "@/schema/billing";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

export const billingRouter = createTRPCRouter({
  status: protectedProcedure
    .input(BillingVoidInputSchema)
    .output(PauseStatusOutSchema)
    .query(async ({ ctx }) => {
      try {
        const { data } = await apiRequest(
          "/billing/status",
          PauseStatusOutSchema,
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

  pause: protectedProcedure
    .input(PauseInSchema)
    .output(PauseStatusOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          "/billing/pause",
          PauseStatusOutSchema,
          {
            method: "POST",
            body: { accept_terms: input.accept_terms },
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  resume: protectedProcedure
    .input(BillingVoidInputSchema)
    .output(PauseStatusOutSchema)
    .mutation(async ({ ctx }) => {
      try {
        const { data } = await apiRequest(
          "/billing/resume",
          PauseStatusOutSchema,
          {
            method: "POST",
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
