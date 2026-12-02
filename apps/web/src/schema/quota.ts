import { z } from "zod";

export const AudioQuotaPeriodSchema = z.enum(["day", "week"]);
export type AudioQuotaPeriod = z.infer<typeof AudioQuotaPeriodSchema>;

export const AudioQuotaOutSchema = z.object({
  period: AudioQuotaPeriodSchema,
  used: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
  resets_at: z.iso.datetime({ offset: true }),
  promo_credits: z.number().int().nonnegative(),
  promo_expires_at: z.iso.datetime({ offset: true }).nullable(),
});
export type AudioQuotaOut = z.infer<typeof AudioQuotaOutSchema>;

export const QuotaVoidInputSchema = z.void();
export type QuotaVoidInput = z.infer<typeof QuotaVoidInputSchema>;
