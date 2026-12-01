import "server-only";
import { createCallerFactory, createTRPCRouter } from "./init";
import { authRouter } from "./routers/auth";
import { healthRouter } from "./routers/health";
import { srsRouter } from "./routers/srs";

export const appRouter = createTRPCRouter({
  auth: authRouter,
  health: healthRouter,
  srs: srsRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
