import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";

Sentry.init({
  ...sentryOptions,
  tunnel: true,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
