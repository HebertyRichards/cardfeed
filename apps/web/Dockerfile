# Railway builds this (ADR 0006). Same Node and pnpm as CI; Next standalone output; runs as a non-root user.
ARG NODE_IMAGE=node:24-slim

FROM ${NODE_IMAGE} AS build
ARG PNPM_VERSION=12.16.1
ENV NEXT_TELEMETRY_DISABLED=1 CI=1
RUN npm install --global --no-fund --no-audit pnpm@${PNPM_VERSION}
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Read at build time: robots.txt and sitemap.xml are static, NEXT_PUBLIC_* is inlined into the browser bundle.
ARG SITE_URL=""
ARG NEXT_PUBLIC_SENTRY_DSN=""
# Only for the source map upload. It lives in this stage, which the final image doesn't copy from.
ARG SENTRY_AUTH_TOKEN=""
ARG SENTRY_PROJECT=""
RUN pnpm build

FROM ${NODE_IMAGE}
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /srv
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# The app user can write only the Next cache, never its own code.
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
EXPOSE 3000
CMD ["node", "server.js"]
