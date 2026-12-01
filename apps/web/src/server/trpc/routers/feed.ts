import "server-only";
import { apiRequest } from "@/lib/api";
import {
  ExchangeOutSchema,
  SendMessageInSchema,
  ThreadInSchema,
  ThreadOutSchema,
  UsagesOutSchema,
} from "@/schema/feed";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

const AI_REQUEST_TIMEOUT_MS = 25_000;

export const feedRouter = createTRPCRouter({
  messages: protectedProcedure
    .input(ThreadInSchema)
    .output(ThreadOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/feed/cards/${input.card_id}/messages`,
          ThreadOutSchema,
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

  sendMessage: protectedProcedure
    .input(SendMessageInSchema)
    .output(ExchangeOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/feed/cards/${input.card_id}/messages`,
          ExchangeOutSchema,
          {
            method: "POST",
            body: { text: input.text },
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

  usage: protectedProcedure
    .output(UsagesOutSchema)
    .query(async ({ ctx }) => {
      try {
        const { data } = await apiRequest("/feed/usage", UsagesOutSchema, {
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
