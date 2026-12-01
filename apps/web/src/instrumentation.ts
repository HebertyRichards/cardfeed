import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";

export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    Sentry.init({
      ...sentryOptions,
      integrations: [Sentry.serveTunnelIntegration()],
    });
  }
}

export const onRequestError = Sentry.captureRequestError;
