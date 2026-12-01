import "server-only";
import { initTRPC, TRPCError } from "@trpc/server";
import { verifyOrigin } from "@/lib/csrf";
import type { TRPCContext } from "./context";

const t = initTRPC.context<TRPCContext>().create();

const csrfOriginMiddleware = t.middleware(({ ctx, type, next }) => {
  if (type === "mutation") {
    const check = verifyOrigin(ctx.origin);
    if (!check.ok) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "FORBIDDEN",
      });
    }
  }
  return next();
});

const requireSessionMiddleware = t.middleware(({ ctx, next }) => {
  if (!ctx.sessionId) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    });
  }
  return next({
    ctx: {
      ...ctx,
      sessionId: ctx.sessionId,
    },
  });
});

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const publicProcedure = t.procedure.use(csrfOriginMiddleware);
export const protectedProcedure = publicProcedure.use(requireSessionMiddleware);
