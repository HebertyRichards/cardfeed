import "server-only";
import { createCallerFactory, createTRPCRouter } from "./init";
import { adminRouter } from "./routers/admin";
import { audioRouter } from "./routers/audio";
import { authRouter } from "./routers/auth";
import { billingRouter } from "./routers/billing";
import { changelogRouter } from "./routers/changelog";
import { curriculumRouter } from "./routers/curriculum";
import { decksRouter } from "./routers/decks";
import { examsRouter } from "./routers/exams";
import { feedRouter } from "./routers/feed";
import { healthRouter } from "./routers/health";
import { quotaRouter } from "./routers/quota";
import { srsRouter } from "./routers/srs";

export const appRouter = createTRPCRouter({
  admin: adminRouter,
  audio: audioRouter,
  auth: authRouter,
  billing: billingRouter,
  changelog: changelogRouter,
  curriculum: curriculumRouter,
  decks: decksRouter,
  exams: examsRouter,
  feed: feedRouter,
  health: healthRouter,
  quota: quotaRouter,
  srs: srsRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
