import "server-only";
import { createCallerFactory, createTRPCRouter } from "./init";
import { adminRouter } from "./routers/admin";
import { authRouter } from "./routers/auth";
import { billingRouter } from "./routers/billing";
import { changelogRouter } from "./routers/changelog";
import { curriculumRouter } from "./routers/curriculum";
import { examsRouter } from "./routers/exams";
import { feedRouter } from "./routers/feed";
import { healthRouter } from "./routers/health";
import { srsRouter } from "./routers/srs";

export const appRouter = createTRPCRouter({
  admin: adminRouter,
  auth: authRouter,
  billing: billingRouter,
  changelog: changelogRouter,
  curriculum: curriculumRouter,
  exams: examsRouter,
  feed: feedRouter,
  health: healthRouter,
  srs: srsRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
