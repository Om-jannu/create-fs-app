# Build from the project root: docker build -f apps/frontend/Dockerfile -t my-app-frontend .
# Another backend URL: add --build-arg NEXT_PUBLIC_API_URL=https://api.example.com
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
# NEXT_PUBLIC_API_URL is built into the browser bundle; NEXT_OUTPUT=standalone switches next.config.ts to standalone output
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_OUTPUT=standalone
RUN ./node_modules/.bin/turbo run build --filter=./apps/frontend

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# Standalone output: server.js and only the files it needs, plus the static assets
COPY --from=builder --chown=node:node /app/apps/frontend/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/frontend/.next/static ./apps/frontend/.next/static
# If you add apps/frontend/public, copy it here as well:
# COPY --from=builder --chown=node:node /app/apps/frontend/public ./apps/frontend/public
USER node
EXPOSE 3000
CMD ["node", "apps/frontend/server.js"]
