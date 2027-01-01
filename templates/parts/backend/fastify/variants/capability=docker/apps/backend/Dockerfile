# Build from the project root: docker build -f apps/backend/Dockerfile -t my-app-backend .
# Run your package manager's install first: the image installs from the lockfile.
FROM node:26-alpine AS base
RUN apk add --no-cache libc6-compat
ENV TURBO_TELEMETRY_DISABLED=1 NEXT_TELEMETRY_DISABLED=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app

FROM base AS builder
COPY . .
RUN if [ -f package-lock.json ]; then npm ci; \
    elif [ -f pnpm-lock.yaml ]; then npm install -g corepack@latest && corepack enable pnpm && pnpm install --frozen-lockfile; \
    elif [ -f yarn.lock ]; then npm install -g corepack@latest && corepack enable yarn && yarn install --frozen-lockfile; \
    else echo "No lockfile found. Run npm/pnpm/yarn install in the project root before docker build." && exit 1; \
    fi
RUN ./node_modules/.bin/turbo run build --filter=./apps/backend

# Production dependencies only, with their install scripts (e.g. the Prisma engines).
# pnpm: `rebuild` runs the dependencies' scripts but not the backend's own postinstall,
# which can need devDependencies that are not installed here; dist/ comes from the builder.
FROM base AS prod-deps
COPY . .
RUN if [ -f package-lock.json ]; then npm ci --omit=dev --workspace=apps/backend; \
    elif [ -f pnpm-lock.yaml ]; then npm install -g corepack@latest && corepack enable pnpm && pnpm install --prod --frozen-lockfile --filter ./apps/backend --ignore-scripts && pnpm --filter ./apps/backend rebuild; \
    elif [ -f yarn.lock ]; then npm install -g corepack@latest && corepack enable yarn && yarn install --production --frozen-lockfile; \
    else echo "No lockfile found. Run npm/pnpm/yarn install in the project root before docker build." && exit 1; \
    fi
FROM base AS runner
ENV NODE_ENV=production
COPY --from=prod-deps --chown=node:node /app/package.json ./package.json
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /app/apps/backend ./apps/backend
COPY --from=builder --chown=node:node /app/apps/backend/dist ./apps/backend/dist
USER node
WORKDIR /app/apps/backend
EXPOSE 3001
CMD ["node", "dist/src/index.js"]
