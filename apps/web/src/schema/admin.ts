import { z } from "zod";
import { PlanSchema, RoleSchema } from "./auth";
import { LanguageCodeSchema, LevelSchema } from "./curriculum";
import {
  DECK_LIMITS,
  DeckRegisterSchema,
  DeckVerdictSchema,
  ModerationCategorySchema,
} from "./decks";

export const AdminAccountStatusSchema = z.enum([
  "active",
  "paused",
  "canceled",
  "expired",
]);
export type AdminAccountStatus = z.infer<typeof AdminAccountStatusSchema>;

export const AdminUserLevelSchema = z.object({
  language: LanguageCodeSchema,
  level: LevelSchema,
});
export type AdminUserLevel = z.infer<typeof AdminUserLevelSchema>;

export const AdminUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  role: RoleSchema,
  email_verified: z.boolean(),
  created_at: z.iso.datetime({ offset: true }),
  plan: PlanSchema,
  status: AdminAccountStatusSchema,
  current_period_end: z.iso.datetime({ offset: true }).nullable(),
  levels: z.array(AdminUserLevelSchema),
});
export type AdminUser = z.infer<typeof AdminUserSchema>;

export const AdminUsersSearchInSchema = z.strictObject({
  q: z.string().trim().max(100).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});
export type AdminUsersSearchIn = z.infer<typeof AdminUsersSearchInSchema>;

export const AdminUsersOutSchema = z.object({
  users: z.array(AdminUserSchema),
});
export type AdminUsersOut = z.infer<typeof AdminUsersOutSchema>;

export const AdminUserIdInSchema = z.strictObject({
  user_id: z.uuid(),
});
export type AdminUserIdIn = z.infer<typeof AdminUserIdInSchema>;

export const GrantCourtesyInSchema = z.strictObject({
  user_id: z.uuid(),
  days: z.number().int().min(1).max(365),
  reason: z.string().trim().min(3).max(500),
});
export type GrantCourtesyIn = z.infer<typeof GrantCourtesyInSchema>;

export const EndCourtesyInSchema = z.strictObject({
  user_id: z.uuid(),
  reason: z.string().trim().min(3).max(500),
});
export type EndCourtesyIn = z.infer<typeof EndCourtesyInSchema>;

export const GrantPromoInSchema = z.strictObject({
  user_id: z.uuid(),
  credits: z.number().int().min(1).max(100),
  days: z.number().int().min(1).max(90),
  reason: z.string().trim().min(3).max(500),
});
export type GrantPromoIn = z.infer<typeof GrantPromoInSchema>;

export const GrantPromoOutSchema = z.object({
  granted: z.literal(true),
});
export type GrantPromoOut = z.infer<typeof GrantPromoOutSchema>;

export const UsageSchema = z.object({
  calls: z.number().int().nonnegative(),
  input_tokens: z.number().int().nonnegative(),
  output_tokens: z.number().int().nonnegative(),
  cost_usd: z.number().nonnegative().nullable(),
});
export type Usage = z.infer<typeof UsageSchema>;

export const AiUsageFeatureSchema = z.enum(["tutor", "word", "speech"]);
export type AiUsageFeature = z.infer<typeof AiUsageFeatureSchema>;

export const UserAiUsageByFeatureSchema = UsageSchema.extend({
  feature: AiUsageFeatureSchema,
});
export type UserAiUsageByFeature = z.infer<typeof UserAiUsageByFeatureSchema>;

export const UserAiUsageByDaySchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  calls: z.number().int().nonnegative(),
  cost_usd: z.number().nonnegative().nullable(),
});
export type UserAiUsageByDay = z.infer<typeof UserAiUsageByDaySchema>;

export const UserAiUsageInSchema = z.strictObject({
  user_id: z.uuid(),
  days: z.number().int().min(1).max(90).optional(),
});
export type UserAiUsageIn = z.infer<typeof UserAiUsageInSchema>;

export const UserAiUsageOutSchema = z.object({
  days: z.number().int().min(1).max(90),
  by_feature: z.array(UserAiUsageByFeatureSchema),
  by_day: z.array(UserAiUsageByDaySchema),
});
export type UserAiUsageOut = z.infer<typeof UserAiUsageOutSchema>;

export const AdminAiUsageInSchema = z.strictObject({
  days: z.number().int().min(1).max(90).optional(),
});
export type AdminAiUsageIn = z.infer<typeof AdminAiUsageInSchema>;

export const AdminAiUsageByPlanSchema = UsageSchema.extend({
  plan: PlanSchema,
});
export type AdminAiUsageByPlan = z.infer<typeof AdminAiUsageByPlanSchema>;

export const AdminAiUsageTopUserSchema = UsageSchema.extend({
  user_id: z.uuid(),
  email: z.string(),
  plan: PlanSchema,
});
export type AdminAiUsageTopUser = z.infer<typeof AdminAiUsageTopUserSchema>;

export const AdminAiUsageOutSchema = z.object({
  days: z.number().int().min(1).max(90),
  by_plan: z.array(AdminAiUsageByPlanSchema),
  top_users: z.array(AdminAiUsageTopUserSchema),
});
export type AdminAiUsageOut = z.infer<typeof AdminAiUsageOutSchema>;

export const AdminActionTypeSchema = z.enum([
  "courtesy_granted",
  "courtesy_ended",
  "promo_granted",
  "changelog_created",
  "changelog_edited",
  "changelog_published",
  "changelog_deleted",
  "deck_card_listed",
  "deck_card_blocked",
  "deck_listed",
  "deck_blocked",
]);
export type AdminActionType = z.infer<typeof AdminActionTypeSchema>;

export const AdminActionSchema = z.object({
  id: z.uuid(),
  created_at: z.iso.datetime({ offset: true }),
  admin_email: z.string(),
  action: AdminActionTypeSchema,
  target_email: z.string().nullable(),
  target_content_id: z.uuid().nullable().optional(),
  reason: z.string().nullable(),
  until: z.iso.datetime({ offset: true }).nullable(),
});
export type AdminAction = z.infer<typeof AdminActionSchema>;

export const AdminActionsInSchema = z.strictObject({
  limit: z.number().int().min(1).max(100).optional(),
  before: z.iso.datetime({ offset: true }).optional(),
});
export type AdminActionsIn = z.infer<typeof AdminActionsInSchema>;

export const AdminActionsOutSchema = z.object({
  actions: z.array(AdminActionSchema),
});
export type AdminActionsOut = z.infer<typeof AdminActionsOutSchema>;

export const AdminQueueKindSchema = z.enum(["card", "deck"]);
export type AdminQueueKind = z.infer<typeof AdminQueueKindSchema>;

export const AdminQueueReasonSchema = z.enum(["review", "sample", "appeal"]);
export type AdminQueueReason = z.infer<typeof AdminQueueReasonSchema>;

export const AdminDeckQueueInSchema = z.strictObject({
  language: LanguageCodeSchema.optional(),
  limit: z.number().int().min(1).max(100).optional(),
});
export type AdminDeckQueueIn = z.infer<typeof AdminDeckQueueInSchema>;

export const AdminQueueItemOutSchema = z.object({
  kind: AdminQueueKindSchema,
  id: z.uuid(),
  deck_id: z.uuid(),
  deck_title: z.string(),
  language: LanguageCodeSchema,
  author_id: z.uuid(),
  reason: AdminQueueReasonSchema,
  version: z.iso.datetime({ offset: true }),
  block_category: z.string().max(32).nullable(),
  description: z.string().nullable().default(null),
  front: z.string().nullable().default(null),
  back: z.string().nullable().default(null),
  example: z.string().nullable().default(null),
  example_back: z.string().nullable().default(null),
  usage_note: z.string().nullable().default(null),
  register: DeckRegisterSchema.nullable().default(null),
  variety: z.string().nullable().default(null),
  review_verdict: DeckVerdictSchema.nullable().default(null),
  review_register: DeckRegisterSchema.nullable().default(null),
  review_suggestion: z.string().nullable().default(null),
  review_reason: z.string().nullable().default(null),
  review_disputed: z.boolean().default(false),
});
export type AdminQueueItemOut = z.infer<typeof AdminQueueItemOutSchema>;

export const AdminQueueOutSchema = z.object({
  items: z.array(AdminQueueItemOutSchema),
});
export type AdminQueueOut = z.infer<typeof AdminQueueOutSchema>;

export const AdminCardEditInSchema = z.strictObject({
  front: z.string().trim().min(1).max(DECK_LIMITS.front).optional(),
  back: z.string().trim().min(1).max(DECK_LIMITS.back).optional(),
  example: z.string().trim().min(1).max(DECK_LIMITS.example).optional(),
  example_back: z.string().trim().min(1).max(DECK_LIMITS.exampleBack).optional(),
  usage_note: z.string().trim().max(DECK_LIMITS.usageNote).nullable().optional(),
});
export type AdminCardEditIn = z.infer<typeof AdminCardEditInSchema>;

export const AdminDeckDecisionInSchema = z.strictObject({
  deck_id: z.uuid(),
  approve: z.boolean(),
  version: z.iso.datetime({ offset: true }),
  category: ModerationCategorySchema.nullable().optional(),
  reason: z.string().trim().min(1).max(500),
});
export type AdminDeckDecisionIn = z.infer<typeof AdminDeckDecisionInSchema>;

export const AdminCardDecisionInSchema = z
  .strictObject({
    card_id: z.uuid(),
    approve: z.boolean(),
    version: z.iso.datetime({ offset: true }),
    category: ModerationCategorySchema.nullable().optional(),
    reason: z.string().trim().min(1).max(500),
    edit: AdminCardEditInSchema.nullable().optional(),
  })
  .refine((data) => data.edit == null || data.approve, {
    message: "edit only goes with approve",
  });
export type AdminCardDecisionIn = z.infer<typeof AdminCardDecisionInSchema>;

export const AdminDecisionOutSchema = z.object({
  decided: z.literal(true),
});
export type AdminDecisionOut = z.infer<typeof AdminDecisionOutSchema>;
