import "server-only";
import { apiRequest } from "@/lib/api";
import {
  AudioUrlClientOutSchema,
  AudioUrlInSchema,
  AudioUrlOutSchema,
  CatalogFillInSchema,
  CatalogFillOutSchema,
  DynamicAudioOutSchema,
  TutorAudioInSchema,
} from "@/schema/audio";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

const TUTOR_AUDIO_TIMEOUT_MS = 30_000;
const CATALOG_FILL_TIMEOUT_MS = 60_000;

export const audioRouter = createTRPCRouter({
  url: protectedProcedure
    .input(AudioUrlInSchema)
    .output(AudioUrlClientOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/audio/${input.audio_asset_id}`,
          AudioUrlOutSchema,
          {
            method: "GET",
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return { url: data.url };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  tutorReply: protectedProcedure
    .input(TutorAudioInSchema)
    .output(DynamicAudioOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/audio/tutor/${input.message_id}`,
          DynamicAudioOutSchema,
          {
            method: "POST",
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
            timeoutMs: TUTOR_AUDIO_TIMEOUT_MS,
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  fillCatalog: protectedProcedure
    .input(CatalogFillInSchema)
    .output(CatalogFillOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/audio/catalog/${encodeURIComponent(input.language)}/${encodeURIComponent(input.level)}/fill`,
          CatalogFillOutSchema,
          {
            method: "POST",
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
            timeoutMs: CATALOG_FILL_TIMEOUT_MS,
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),
});
