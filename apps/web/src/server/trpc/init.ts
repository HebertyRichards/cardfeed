import "server-only";
import { initTRPC, TRPCError } from "@trpc/server";
import { apiRequest } from "@/lib/api";
import { verifyOrigin } from "@/lib/csrf";
import { UserOutSchema } from "@/schema/auth";
import type { TRPCContext } from "./context";
import { mapApiErrorToTRPCError } from "./errors";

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

// Fail closed when a procedure calls a non-admin FastAPI endpoint (e.g. /health/ready).
const requireAdminMiddleware = t.middleware(async ({ ctx, next }) => {
  let role: string;
  try {
    const { data } = await apiRequest("/auth/me", UserOutSchema, {
      method: "GET",
      headers: ctx.apiHeaders,
      acceptStatuses: [200],
    });
    role = data.role;
  } catch (error: unknown) {
    throw mapApiErrorToTRPCError(error);
  }

  if (role !== "admin") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "FORBIDDEN",
    });
  }

  return next();
});

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const publicProcedure = t.procedure.use(csrfOriginMiddleware);
export const protectedProcedure = publicProcedure.use(requireSessionMiddleware);
export const adminProcedure = protectedProcedure.use(requireAdminMiddleware);
