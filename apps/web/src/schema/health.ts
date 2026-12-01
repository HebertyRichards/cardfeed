import { z } from "zod";

export const HealthCheckStatusSchema = z.enum(["ok", "fail"]);
export type HealthCheckStatus = z.infer<typeof HealthCheckStatusSchema>;

export const HealthStatusSchema = z.enum(["ok", "unavailable"]);
export type HealthStatus = z.infer<typeof HealthStatusSchema>;

export const HealthChecksSchema = z.object({
  database: HealthCheckStatusSchema,
  redis: HealthCheckStatusSchema,
});
export type HealthChecks = z.infer<typeof HealthChecksSchema>;

export const HealthReadyOutSchema = z.object({
  status: HealthStatusSchema,
  checks: HealthChecksSchema,
});
export type HealthReadyOut = z.infer<typeof HealthReadyOutSchema>;

export const HealthUnreachableReasonSchema = z.enum([
  "missing_config",
  "timeout",
  "network",
  "invalid_response",
]);
export type HealthUnreachableReason = z.infer<
  typeof HealthUnreachableReasonSchema
>;

export const HealthReadyInputSchema = z.void();
export type HealthReadyInput = z.infer<typeof HealthReadyInputSchema>;

const HealthChecksOnlySchema = HealthReadyOutSchema.pick({ checks: true });

export const HealthReadyOutputSchema = z.discriminatedUnion("state", [
  HealthChecksOnlySchema.extend({ state: z.literal("ready") }),
  HealthChecksOnlySchema.extend({ state: z.literal("degraded") }),
  z.object({
    state: z.literal("unreachable"),
    reason: HealthUnreachableReasonSchema,
  }),
]);
export type HealthReadyOutput = z.infer<typeof HealthReadyOutputSchema>;
