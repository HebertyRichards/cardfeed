import { z } from "zod";

export const AdminChangelogEntrySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string(),
  published_at: z.iso.datetime({ offset: true }).nullable(),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
});
export type AdminChangelogEntry = z.infer<typeof AdminChangelogEntrySchema>;

export const AdminChangelogListOutSchema = z.object({
  entries: z.array(AdminChangelogEntrySchema),
});
export type AdminChangelogListOut = z.infer<typeof AdminChangelogListOutSchema>;

export const CreateChangelogInSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(2000),
});
export type CreateChangelogIn = z.infer<typeof CreateChangelogInSchema>;

export const UpdateChangelogInSchema = z
  .strictObject({
    entry_id: z.uuid(),
    title: z.string().trim().min(1).max(120).optional(),
    body: z.string().trim().min(1).max(2000).optional(),
  })
  .refine((value) => value.title !== undefined || value.body !== undefined, {
    message: "Provide title or body",
  });
export type UpdateChangelogIn = z.infer<typeof UpdateChangelogInSchema>;

export const ChangelogEntryIdInSchema = z.strictObject({
  entry_id: z.uuid(),
});
export type ChangelogEntryIdIn = z.infer<typeof ChangelogEntryIdInSchema>;

export const DeleteChangelogOutSchema = z.object({
  deleted: z.literal(true),
});
export type DeleteChangelogOut = z.infer<typeof DeleteChangelogOutSchema>;

export const PublicChangelogEntrySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string(),
  published_at: z.iso.datetime({ offset: true }),
});
export type PublicChangelogEntry = z.infer<typeof PublicChangelogEntrySchema>;

export const PublicChangelogListOutSchema = z.object({
  entries: z.array(PublicChangelogEntrySchema),
});
export type PublicChangelogListOut = z.infer<
  typeof PublicChangelogListOutSchema
>;

export const ChangelogVoidInputSchema = z.void();
export type ChangelogVoidInput = z.infer<typeof ChangelogVoidInputSchema>;
