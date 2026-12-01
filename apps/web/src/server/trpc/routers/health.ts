import "server-only";
import { getHealthReady } from "@/lib/api";
import {
  HealthReadyInputSchema,
  HealthReadyOutputSchema,
} from "@/schema/health";
import { createTRPCRouter, publicProcedure } from "../init";

export const healthRouter = createTRPCRouter({
  ready: publicProcedure
    .input(HealthReadyInputSchema)
    .output(HealthReadyOutputSchema)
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
