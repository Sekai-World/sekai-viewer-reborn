FROM node:26-alpine AS deps

WORKDIR /repo
RUN npm install -g corepack@0.36.0 && corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY patches ./patches
COPY apps/sekai-viewer-neo/package.json apps/sekai-viewer-neo/package.json
COPY packages/i18n-runtime/package.json packages/i18n-runtime/package.json
COPY packages/i18n-source/package.json packages/i18n-source/package.json
COPY packages/ui-shell/package.json packages/ui-shell/package.json

RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build

COPY . .
RUN rm tsconfig.json \
  && pnpm install --frozen-lockfile --ignore-scripts
RUN pnpm rebuild esbuild
RUN pnpm --filter @apps/sekai-viewer-neo exec svelte-kit sync
RUN pnpm --filter @apps/sekai-viewer-neo build

FROM node:26-alpine AS runner

WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=build /repo/apps/sekai-viewer-neo/build ./build

USER appuser
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

EXPOSE 3000
CMD ["node", "build"]
