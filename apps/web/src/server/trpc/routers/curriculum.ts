import "server-only";
import { apiRequest, apiRequestVoid } from "@/lib/api";
import {
  AdminCardListApiSchema,
  AdminCardOutSchema,
  AdminCardsOutSchema,
  BandsApiOutSchema,
  CreateAdminCardInSchema,
  CurriculumVoidInputSchema,
  DropCardInSchema,
  FillDraftsInSchema,
  FillOutSchema,
  GetBandsInSchema,
  ImportOutSchema,
  ImportWordsRequestSchema,
  LanguageInSchema,
  LanguageListApiSchema,
  LanguageOutSchema,
  LanguagesOutSchema,
  ListAdminCardsInSchema,
  PublishCardInSchema,
  PublishLevelInSchema,
  PublishOutSchema,
  ReportCardInSchema,
  ReportCardOutSchema,
  SetBandsInSchema,
  SetBandsOutSchema,
  UpdateAdminCardInSchema,
} from "@/schema/curriculum";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

const IMPORT_TIMEOUT_MS = 30_000;
// Two sequential AI calls (draft + review), up to 3 attempts x 12 s plus backoff each (~76 s worst case).
const FILL_DRAFTS_TIMEOUT_MS = 90_000;

function withNativeQuery(path: string, native?: string): string {
  if (!native) {
    return path;
  }
  const params = new URLSearchParams({ native });
  return `${path}?${params.toString()}`;
}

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

  languages: protectedProcedure
    .input(CurriculumVoidInputSchema)
    .output(LanguagesOutSchema)
    .query(async ({ ctx }) => {
      try {
        const { data } = await apiRequest(
          "/curriculum/languages",
          LanguageListApiSchema,
          {
            method: "GET",
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return { languages: data };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  saveLanguage: protectedProcedure
    .input(LanguageInSchema)
    .output(LanguageOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          "/curriculum/languages",
          LanguageOutSchema,
          {
            method: "PUT",
            body: input,
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  bands: protectedProcedure
    .input(GetBandsInSchema)
    .output(SetBandsOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/curriculum/${encodeURIComponent(input.language)}/bands`,
          BandsApiOutSchema,
          {
            method: "GET",
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return { bands: data };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  setBands: protectedProcedure
    .input(SetBandsInSchema)
    .output(SetBandsOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/curriculum/${encodeURIComponent(input.language)}/bands`,
          BandsApiOutSchema,
          {
            method: "PUT",
            body: { bands: input.bands },
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return { bands: data };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  importWords: protectedProcedure
    .input(ImportWordsRequestSchema)
    .output(ImportOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/curriculum/${encodeURIComponent(input.language)}/imports`,
          ImportOutSchema,
          {
            method: "POST",
            body: {
              source_name: input.source_name,
              license: input.license,
              words: input.words,
            },
            headers: ctx.apiHeaders,
            acceptStatuses: [201],
            timeoutMs: IMPORT_TIMEOUT_MS,
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  fillDrafts: protectedProcedure
    .input(FillDraftsInSchema)
    .output(FillOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const path = withNativeQuery(
          `/curriculum/${encodeURIComponent(input.language)}/drafts/fill`,
          input.native,
        );
        const { data } = await apiRequest(path, FillOutSchema, {
          method: "POST",
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
          timeoutMs: FILL_DRAFTS_TIMEOUT_MS,
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  listCards: protectedProcedure
    .input(ListAdminCardsInSchema)
    .output(AdminCardsOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const params = new URLSearchParams();
        if (input.status !== undefined) {
          params.set("status", input.status);
        }
        if (input.flagged !== undefined) {
          params.set("flagged", String(input.flagged));
        }
        if (input.native !== undefined) {
          params.set("native", input.native);
        }
        const query = params.toString();
        const basePath = `/curriculum/${encodeURIComponent(input.language)}/${encodeURIComponent(input.level)}/cards`;
        const { data } = await apiRequest(
          query ? `${basePath}?${query}` : basePath,
          AdminCardListApiSchema,
          {
            method: "GET",
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return { cards: data };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  createCard: protectedProcedure
    .input(CreateAdminCardInSchema)
    .output(AdminCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const path = withNativeQuery(
          `/curriculum/${encodeURIComponent(input.language)}/${encodeURIComponent(input.level)}/cards`,
          input.native,
        );
        const { data } = await apiRequest(path, AdminCardOutSchema, {
          method: "POST",
          body: {
            front: input.front,
            back: input.back,
            example: input.example,
            example_back: input.example_back,
            usage_note: input.usage_note ?? null,
            part_of_speech: input.part_of_speech ?? null,
          },
          headers: ctx.apiHeaders,
          acceptStatuses: [201],
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  updateCard: protectedProcedure
    .input(UpdateAdminCardInSchema)
    .output(AdminCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const path = withNativeQuery(
          `/curriculum/cards/${input.card_id}`,
          input.native,
        );
        const body: Record<string, string | null> = {};
        if (input.front !== undefined) body.front = input.front;
        if (input.back !== undefined) body.back = input.back;
        if (input.example !== undefined) body.example = input.example;
        if (input.example_back !== undefined) body.example_back = input.example_back;
        if (input.usage_note !== undefined) body.usage_note = input.usage_note;
        if (input.part_of_speech !== undefined) {
          body.part_of_speech = input.part_of_speech;
        }
        const { data } = await apiRequest(path, AdminCardOutSchema, {
          method: "PATCH",
          body,
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  publishCard: protectedProcedure
    .input(PublishCardInSchema)
    .output(AdminCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const path = withNativeQuery(
          `/curriculum/cards/${input.card_id}/publish`,
          input.native,
        );
        const { data } = await apiRequest(path, AdminCardOutSchema, {
          method: "POST",
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  dropCard: protectedProcedure
    .input(DropCardInSchema)
    .output(AdminCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/curriculum/cards/${input.card_id}/drop`,
          AdminCardOutSchema,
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

  publishLevel: protectedProcedure
    .input(PublishLevelInSchema)
    .output(PublishOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const path = withNativeQuery(
          `/curriculum/${encodeURIComponent(input.language)}/${encodeURIComponent(input.level)}/publish`,
          input.native,
        );
        const { data } = await apiRequest(path, PublishOutSchema, {
          method: "POST",
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),
});
