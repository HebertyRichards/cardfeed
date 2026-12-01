import "server-only";
import { createCallerFactory, createTRPCRouter } from "./init";
import { authRouter } from "./routers/auth";
import { curriculumRouter } from "./routers/curriculum";
import { examsRouter } from "./routers/exams";
import { feedRouter } from "./routers/feed";
import { healthRouter } from "./routers/health";
import { srsRouter } from "./routers/srs";

export const appRouter = createTRPCRouter({
  auth: authRouter,
  curriculum: curriculumRouter,
  exams: examsRouter,
  feed: feedRouter,
  health: healthRouter,
  srs: srsRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
