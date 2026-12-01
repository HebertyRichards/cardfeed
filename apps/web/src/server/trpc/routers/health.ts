import "server-only";
import { z } from "zod";
import { getHealthReady, healthCheckStatusSchema } from "@/lib/api";
import { createTRPCRouter, publicProcedure } from "../init";

const healthChecksOutputSchema = z.object({
  database: healthCheckStatusSchema,
  redis: healthCheckStatusSchema,
});

export const healthReadyInputSchema = z.void();

export const healthReadyOutputSchema = z.discriminatedUnion("state", [
  z.object({
    state: z.literal("ready"),
    checks: healthChecksOutputSchema,
  }),
  z.object({
    state: z.literal("degraded"),
    checks: healthChecksOutputSchema,
  }),
  z.object({
    state: z.literal("unreachable"),
    reason: z.enum([
      "missing_config",
      "timeout",
      "network",
      "invalid_response",
    ]),
  }),
]);

export type HealthReadyOutput = z.infer<typeof healthReadyOutputSchema>;

export const healthRouter = createTRPCRouter({
  ready: publicProcedure
    .input(healthReadyInputSchema)
    .output(healthReadyOutputSchema)
    .query(async ({ ctx }) => {
      const result = await getHealthReady({ headers: ctx.apiHeaders });
      if (result.state === "unreachable") {
        return {
          state: "unreachable" as const,
          reason: result.reason,
        };
      }
      return {
        state: result.state,
        checks: {
          database: result.data.checks.database,
          redis: result.data.checks.redis,
        },
      };
    }),
});
