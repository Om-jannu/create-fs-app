# Build from the project root: docker build -f apps/frontend/Dockerfile -t my-app-frontend .
# Run your package manager's install first: the image installs from the lockfile.
FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
ENV TURBO_TELEMETRY_DISABLED=1 NEXT_TELEMETRY_DISABLED=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app

FROM base AS builder
COPY . .
RUN if [ -f package-lock.json ]; then npm ci; \
    elif [ -f pnpm-lock.yaml ]; then corepack enable pnpm && pnpm install --frozen-lockfile; \
    elif [ -f yarn.lock ]; then corepack enable yarn && yarn install --frozen-lockfile; \
    else echo "No lockfile found. Run npm/pnpm/yarn install in the project root before docker build." && exit 1; \
    fi
RUN ./node_modules/.bin/turbo run build --filter=./apps/frontend

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/apps/frontend ./apps/frontend
USER node
WORKDIR /app/apps/frontend
EXPOSE 3000
CMD ["npm", "run", "start"]
