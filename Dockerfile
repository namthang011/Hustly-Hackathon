# Multi-stage Dockerfile for Hustly LiveOps
# Uses node:22-bookworm-slim (glibc required for @napi-rs/canvas and pdf-parse)

FROM node:22-bookworm-slim AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# Include migration/seed assets so the `deps` target can run db:migrate and db:seed
COPY tsconfig.json drizzle.config.ts ./
COPY drizzle ./drizzle
COPY data ./data
COPY scripts ./scripts
COPY src/server/db ./src/server/db

FROM deps AS builder
WORKDIR /app

ENV DOCKER_BUILD=1
ENV NEXT_TELEMETRY_DISABLED=1

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r) => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1));"]

CMD ["node", "server.js"]
