import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const securityHeaders = [
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
];

const noReferrerHeaders = [
  {
    key: "Referrer-Policy",
    value: "no-referrer",
  },
];

// Token-bearing and account-security routes must never leak query tokens via Referer.
const NO_REFERRER_PATHS = [
  "/forgot-password",
  "/reset-password",
  "/confirm-email-change",
  "/account",
  "/account/security",
] as const;

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      ...NO_REFERRER_PATHS.map((source) => ({
        source,
        headers: noReferrerHeaders,
      })),
    ];
  },
};

const hasSentryAuthToken = Boolean(process.env.SENTRY_AUTH_TOKEN);

export default withSentryConfig(withNextIntl(nextConfig), {
  telemetry: false,
  silent: !process.env.CI,
  sourcemaps: {
    upload: hasSentryAuthToken,
    injectDebugIds: hasSentryAuthToken,
  },
});
