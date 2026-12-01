import { z } from "zod";
import { PlanSchema } from "./auth";

export const SubscriptionStatusSchema = z.enum(["active", "paused"]);
export type SubscriptionStatus = z.infer<typeof SubscriptionStatusSchema>;

export const PauseStatusOutSchema = z.object({
  plan: PlanSchema,
  status: SubscriptionStatusSchema,
  can_pause: z.boolean(),
  can_resume: z.boolean(),
  paused_at: z.iso.datetime({ offset: true }).nullable(),
  min_resume_at: z.iso.datetime({ offset: true }).nullable(),
  max_resume_at: z.iso.datetime({ offset: true }).nullable(),
});
export type PauseStatusOut = z.infer<typeof PauseStatusOutSchema>;

export const PauseInSchema = z.strictObject({
  accept_terms: z.literal(true),
});
export type PauseIn = z.infer<typeof PauseInSchema>;

export const BillingVoidInputSchema = z.void();
export type BillingVoidInput = z.infer<typeof BillingVoidInputSchema>;
