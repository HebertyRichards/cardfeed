import "server-only";
import { createCallerFactory, createTRPCRouter } from "./init";
import { authRouter } from "./routers/auth";
import { billingRouter } from "./routers/billing";
import { curriculumRouter } from "./routers/curriculum";
import { examsRouter } from "./routers/exams";
import { healthRouter } from "./routers/health";
import { srsRouter } from "./routers/srs";

export const appRouter = createTRPCRouter({
  auth: authRouter,
  billing: billingRouter,
  curriculum: curriculumRouter,
  exams: examsRouter,
  health: healthRouter,
  srs: srsRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
