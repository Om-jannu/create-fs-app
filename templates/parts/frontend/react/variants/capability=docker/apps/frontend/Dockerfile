# Build from the project root: docker build -f apps/frontend/Dockerfile -t my-app-frontend .
# Another backend URL: add --build-arg VITE_API_URL=https://api.example.com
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
# VITE_API_URL is built into the browser bundle
ARG VITE_API_URL=http://localhost:3001
ENV VITE_API_URL=$VITE_API_URL
RUN ./node_modules/.bin/turbo run build --filter=./apps/frontend

FROM nginx:stable-alpine AS runner
COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html
EXPOSE 80
