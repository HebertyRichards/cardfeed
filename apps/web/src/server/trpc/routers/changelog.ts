import "server-only";
import { apiRequest, apiRequestVoid } from "@/lib/api";
import {
  AdminChangelogEntrySchema,
  AdminChangelogListOutSchema,
  ChangelogEntryIdInSchema,
  ChangelogVoidInputSchema,
  CreateChangelogInSchema,
  DeleteChangelogOutSchema,
  PublicChangelogListOutSchema,
  UpdateChangelogInSchema,
} from "@/schema/changelog";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure } from "../init";

export const changelogRouter = createTRPCRouter({
  list: protectedProcedure
    .input(ChangelogVoidInputSchema)
    .output(PublicChangelogListOutSchema)
    .query(async ({ ctx }) => {
      try {
        const { data } = await apiRequest(
          "/changelog",
          PublicChangelogListOutSchema,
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

  adminList: protectedProcedure
    .input(ChangelogVoidInputSchema)
    .output(AdminChangelogListOutSchema)
    .query(async ({ ctx }) => {
      try {
        const { data } = await apiRequest(
          "/admin/changelog",
          AdminChangelogListOutSchema,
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
    .input(CreateChangelogInSchema)
    .output(AdminChangelogEntrySchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          "/admin/changelog",
          AdminChangelogEntrySchema,
          {
            method: "POST",
            body: {
              title: input.title,
              body: input.body,
            },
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
    .input(UpdateChangelogInSchema)
    .output(AdminChangelogEntrySchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const body: { title?: string; body?: string } = {};
        if (input.title !== undefined) body.title = input.title;
        if (input.body !== undefined) body.body = input.body;

        const { data } = await apiRequest(
          `/admin/changelog/${input.entry_id}`,
          AdminChangelogEntrySchema,
          {
            method: "PATCH",
            body,
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );
        return data;
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  publish: protectedProcedure
    .input(ChangelogEntryIdInSchema)
    .output(AdminChangelogEntrySchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          `/admin/changelog/${input.entry_id}/publish`,
          AdminChangelogEntrySchema,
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

  remove: protectedProcedure
    .input(ChangelogEntryIdInSchema)
    .output(DeleteChangelogOutSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await apiRequestVoid(`/admin/changelog/${input.entry_id}`, {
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
