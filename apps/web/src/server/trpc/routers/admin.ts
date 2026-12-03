import "server-only";
import { apiRequest, apiRequestVoid } from "@/lib/api";
import {
  AdminActionsInSchema,
  AdminActionsOutSchema,
  AdminAiUsageInSchema,
  AdminAiUsageOutSchema,
  AdminCardDecisionInSchema,
  AdminDecisionOutSchema,
  AdminDeckDecisionInSchema,
  AdminDeckQueueInSchema,
  AdminQueueOutSchema,
  AdminUserIdInSchema,
  AdminUserSchema,
  AdminUsersOutSchema,
  AdminUsersSearchInSchema,
  EndCourtesyInSchema,
  GrantCourtesyInSchema,
  GrantPromoInSchema,
  GrantPromoOutSchema,
  UserAiUsageInSchema,
  UserAiUsageOutSchema,
} from "@/schema/admin";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

export const adminRouter = createTRPCRouter({
  users: protectedProcedure
    .input(AdminUsersSearchInSchema)
    .output(AdminUsersOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const params = new URLSearchParams();
        if (input.q !== undefined && input.q.length > 0) {
          params.set("q", input.q);
        }
        if (input.limit !== undefined) {
          params.set("limit", String(input.limit));
        }
        const query = params.toString();
        const path = query ? `/admin/users?${query}` : "/admin/users";
        const { data } = await apiRequest(path, AdminUsersOutSchema, {
          method: "GET",
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  userDetail: protectedProcedure
    .input(AdminUserIdInSchema)
    .output(AdminUserSchema)
    .query(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/admin/users/${input.user_id}`,
          AdminUserSchema,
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

  grantCourtesy: protectedProcedure
    .input(GrantCourtesyInSchema)
    .output(AdminUserSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/admin/users/${input.user_id}/courtesy`,
          AdminUserSchema,
          {
            method: "POST",
            body: {
              days: input.days,
              reason: input.reason,
            },
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  endCourtesy: protectedProcedure
    .input(EndCourtesyInSchema)
    .output(AdminUserSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/admin/users/${input.user_id}/courtesy/end`,
          AdminUserSchema,
          {
            method: "POST",
            body: {
              reason: input.reason,
            },
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  grantPromo: protectedProcedure
    .input(GrantPromoInSchema)
    .output(GrantPromoOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await apiRequestVoid(`/admin/users/${input.user_id}/promo-credits`, {
          method: "POST",
          body: {
            credits: input.credits,
            days: input.days,
            reason: input.reason,
          },
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { granted: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  userAiUsage: protectedProcedure
    .input(UserAiUsageInSchema)
    .output(UserAiUsageOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const params = new URLSearchParams();
        if (input.days !== undefined) {
          params.set("days", String(input.days));
        }
        const query = params.toString();
        const basePath = `/admin/users/${input.user_id}/ai-usage`;
        const { data } = await apiRequest(
          query ? `${basePath}?${query}` : basePath,
          UserAiUsageOutSchema,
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

  aiUsage: protectedProcedure
    .input(AdminAiUsageInSchema)
    .output(AdminAiUsageOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const params = new URLSearchParams();
        if (input.days !== undefined) {
          params.set("days", String(input.days));
        }
        const query = params.toString();
        const path = query ? `/admin/ai-usage?${query}` : "/admin/ai-usage";
        const { data } = await apiRequest(path, AdminAiUsageOutSchema, {
          method: "GET",
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  actions: protectedProcedure
    .input(AdminActionsInSchema)
    .output(AdminActionsOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const params = new URLSearchParams();
        if (input.limit !== undefined) {
          params.set("limit", String(input.limit));
        }
        if (input.before !== undefined) {
          params.set("before", input.before);
        }
        const query = params.toString();
        const path = query ? `/admin/actions?${query}` : "/admin/actions";
        const { data } = await apiRequest(path, AdminActionsOutSchema, {
          method: "GET",
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  deckQueue: protectedProcedure
    .input(AdminDeckQueueInSchema)
    .output(AdminQueueOutSchema)
    .query(async ({ ctx, input }) => {
      try {
        const params = new URLSearchParams();
        if (input.language !== undefined) {
          params.set("language", input.language);
        }
        if (input.limit !== undefined) {
          params.set("limit", String(input.limit));
        }
        const query = params.toString();
        const path = query
          ? `/admin/decks/queue?${query}`
          : "/admin/decks/queue";
        const { data } = await apiRequest(path, AdminQueueOutSchema, {
          method: "GET",
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  decideDeckCard: protectedProcedure
    .input(AdminCardDecisionInSchema)
    .output(AdminDecisionOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const body: Record<string, unknown> = {
          approve: input.approve,
          version: input.version,
          reason: input.reason,
        };
        if (input.category !== undefined) {
          body.category = input.category;
        }
        if (input.edit !== undefined && input.edit !== null) {
          const editBody: Record<string, unknown> = {};
          if (input.edit.front !== undefined) editBody.front = input.edit.front;
          if (input.edit.back !== undefined) editBody.back = input.edit.back;
          if (input.edit.example !== undefined) {
            editBody.example = input.edit.example;
          }
          if (input.edit.example_back !== undefined) {
            editBody.example_back = input.edit.example_back;
          }
          if (input.edit.usage_note !== undefined) {
            editBody.usage_note =
              input.edit.usage_note && input.edit.usage_note.length > 0
                ? input.edit.usage_note
                : null;
          }
          body.edit = editBody;
        }
        await apiRequestVoid(`/admin/decks/cards/${input.card_id}/decision`, {
          method: "POST",
          body,
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { decided: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  decideDeck: protectedProcedure
    .input(AdminDeckDecisionInSchema)
    .output(AdminDecisionOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const body: Record<string, unknown> = {
          approve: input.approve,
          version: input.version,
          reason: input.reason,
        };
        if (input.category !== undefined) {
          body.category = input.category;
        }
        await apiRequestVoid(`/admin/decks/${input.deck_id}/decision`, {
          method: "POST",
          body,
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { decided: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),
});
