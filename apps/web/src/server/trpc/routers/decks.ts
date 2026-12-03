import "server-only";
import { apiRequest, apiRequestVoid } from "@/lib/api";
import {
  AddDeckCardInSchema,
  AppealOutSchema,
  CreateDeckInSchema,
  DeckCardIdInSchema,
  DeckCardOutSchema,
  DeckCardsOutSchema,
  DeckIdInSchema,
  DeckOutSchema,
  DecksOutSchema,
  DeleteDeckCardOutSchema,
  DeleteDeckOutSchema,
  ListDecksInSchema,
  PublicCardsOutSchema,
  PublicDecksInSchema,
  PublicDecksOutSchema,
  PublishDeckOutSchema,
  UpdateDeckCardInSchema,
  UpdateDeckInSchema,
} from "@/schema/decks";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

// Moderation (10 s) plus one AI review call with retries can take ~38 s.
const AI_CHECK_TIMEOUT_MS = 60_000;
const PUBLISH_TIMEOUT_MS = 60_000;

export const decksRouter = createTRPCRouter({
  list: protectedProcedure
    .input(ListDecksInSchema)
    .output(DecksOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/decks/${encodeURIComponent(input.language)}`,
          DecksOutSchema,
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

  create: protectedProcedure
    .input(CreateDeckInSchema)
    .output(DeckOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const body: Record<string, unknown> = { title: input.title };
        if (input.description !== undefined) {
          body.description =
            input.description && input.description.length > 0
              ? input.description
              : null;
        }
        const { data } = await apiRequest(
          `/decks/${encodeURIComponent(input.language)}`,
          DeckOutSchema,
          {
            method: "POST",
            body,
            headers: ctx.apiHeaders,
            acceptStatuses: [201],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  update: protectedProcedure
    .input(UpdateDeckInSchema)
    .output(DeckOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const body: Record<string, unknown> = {};
        if (input.title !== undefined) {
          body.title = input.title;
        }
        if (input.description !== undefined) {
          body.description =
            input.description && input.description.length > 0
              ? input.description
              : null;
        }
        if (input.active !== undefined) {
          body.active = input.active;
        }
        const { data } = await apiRequest(
          `/decks/${input.deck_id}`,
          DeckOutSchema,
          {
            method: "PATCH",
            body,
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
            timeoutMs: AI_CHECK_TIMEOUT_MS,
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  remove: protectedProcedure
    .input(DeckIdInSchema)
    .output(DeleteDeckOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await apiRequestVoid(`/decks/${input.deck_id}`, {
          method: "DELETE",
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { deleted: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  cards: protectedProcedure
    .input(DeckIdInSchema)
    .output(DeckCardsOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/decks/${input.deck_id}/cards`,
          DeckCardsOutSchema,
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

  addCard: protectedProcedure
    .input(AddDeckCardInSchema)
    .output(DeckCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/decks/${input.deck_id}/cards`,
          DeckCardOutSchema,
          {
            method: "POST",
            body: {
              front: input.front,
              back: input.back,
              example: input.example,
              example_back: input.example_back,
              usage_note:
                input.usage_note && input.usage_note.length > 0
                  ? input.usage_note
                  : null,
              register: input.register,
              variety: input.variety,
            },
            headers: ctx.apiHeaders,
            acceptStatuses: [201],
            timeoutMs: AI_CHECK_TIMEOUT_MS,
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  updateCard: protectedProcedure
    .input(UpdateDeckCardInSchema)
    .output(DeckCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const body: Record<string, unknown> = {};
        if (input.front !== undefined) body.front = input.front;
        if (input.back !== undefined) body.back = input.back;
        if (input.example !== undefined) body.example = input.example;
        if (input.example_back !== undefined) {
          body.example_back = input.example_back;
        }
        if (input.usage_note !== undefined) {
          body.usage_note =
            input.usage_note && input.usage_note.length > 0
              ? input.usage_note
              : null;
        }
        if (input.register !== undefined) body.register = input.register;
        if (input.variety !== undefined) body.variety = input.variety;

        const { data } = await apiRequest(
          `/decks/cards/${input.card_id}`,
          DeckCardOutSchema,
          {
            method: "PATCH",
            body,
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
            timeoutMs: AI_CHECK_TIMEOUT_MS,
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  deleteCard: protectedProcedure
    .input(DeckCardIdInSchema)
    .output(DeleteDeckCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await apiRequestVoid(`/decks/cards/${input.card_id}`, {
          method: "DELETE",
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { deleted: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  publish: protectedProcedure
    .input(DeckIdInSchema)
    .output(PublishDeckOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/decks/${input.deck_id}/publish`,
          PublishDeckOutSchema,
          {
            method: "POST",
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
            timeoutMs: PUBLISH_TIMEOUT_MS,
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  unpublish: protectedProcedure
    .input(DeckIdInSchema)
    .output(DeckOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/decks/${input.deck_id}/unpublish`,
          DeckOutSchema,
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

  appealDeck: protectedProcedure
    .input(DeckIdInSchema)
    .output(AppealOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await apiRequestVoid(`/decks/${input.deck_id}/appeal`, {
          method: "POST",
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { appealed: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  appealCard: protectedProcedure
    .input(DeckCardIdInSchema)
    .output(AppealOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await apiRequestVoid(`/decks/cards/${input.card_id}/appeal`, {
          method: "POST",
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { appealed: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  disputeCard: protectedProcedure
    .input(DeckCardIdInSchema)
    .output(DeckCardOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/decks/cards/${input.card_id}/dispute`,
          DeckCardOutSchema,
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

  publicList: protectedProcedure
    .input(PublicDecksInSchema)
    .output(PublicDecksOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const params = new URLSearchParams();
        if (input.q !== undefined && input.q.length > 0) {
          params.set("q", input.q);
        }
        const query = params.toString();
        const basePath = `/decks/public/${encodeURIComponent(input.language)}`;
        const { data } = await apiRequest(
          query ? `${basePath}?${query}` : basePath,
          PublicDecksOutSchema,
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

  publicCards: protectedProcedure
    .input(DeckIdInSchema)
    .output(PublicCardsOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/decks/public/${input.deck_id}/cards`,
          PublicCardsOutSchema,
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

  copyPublic: protectedProcedure
    .input(DeckIdInSchema)
    .output(DeckOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/decks/public/${input.deck_id}/copy`,
          DeckOutSchema,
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
});
