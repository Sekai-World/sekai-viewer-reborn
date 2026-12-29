FROM node:26-alpine AS deps

WORKDIR /repo
RUN npm install -g corepack@0.36.0 && corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY patches ./patches
COPY apps/sekai-viewer-neo/package.json apps/sekai-viewer-neo/package.json
COPY packages/i18n-runtime/package.json packages/i18n-runtime/package.json
COPY packages/i18n-source/package.json packages/i18n-source/package.json
COPY packages/image-composer/package.json packages/image-composer/package.json
COPY packages/live2d-story-player/package.json packages/live2d-story-player/package.json
COPY packages/music-download/package.json packages/music-download/package.json
COPY packages/sekai-domain/package.json packages/sekai-domain/package.json
COPY packages/supporter-state/package.json packages/supporter-state/package.json
COPY packages/ui-shell/package.json packages/ui-shell/package.json

RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build

COPY . .
RUN rm tsconfig.json \
  && pnpm install --frozen-lockfile --ignore-scripts
RUN pnpm rebuild esbuild
RUN pnpm --filter @apps/sekai-viewer-neo exec svelte-kit sync
RUN pnpm --filter @apps/sekai-viewer-neo build
# WAV tagging loads its WASM module relative to the installed package.
RUN taglib="$(readlink -f apps/sekai-viewer-neo/node_modules/taglib-wasm)" \
  && mkdir -p /runtime/node_modules/@msgpack \
  && cp -RL "$taglib" /runtime/node_modules/taglib-wasm \
  && cp -RL "$taglib/../@msgpack/msgpack" /runtime/node_modules/@msgpack/msgpack \
  && rm -rf /runtime/node_modules/taglib-wasm/node_modules
# adapter-node keeps sharp external (the composed pictures of /img): it ships with its JS
# dependencies and the prebuilt linux-musl x64 binding and libvips (the published image is
# linux/amd64), checked here so a lockfile without them fails the build instead of the first
# `/img/` request.
RUN sharp="$(readlink -f apps/sekai-viewer-neo/node_modules/sharp)" \
  && store="$(dirname "$sharp")" \
  && version="$(node -p "require('$sharp/package.json').version")" \
  && test -f "$store/@img/sharp-linuxmusl-x64/lib/sharp-linuxmusl-x64-$version.node" \
  && test -d "$store/@img/sharp-libvips-linuxmusl-x64/lib" \
  && mkdir -p /runtime/node_modules/@img \
  && cp -RL "$sharp" /runtime/node_modules/sharp \
  && for dependency in detect-libc semver; do \
    test -f "$store/$dependency/package.json" \
    && cp -RL "$store/$dependency" "/runtime/node_modules/$dependency"; \
  done \
  && for dependency in colour sharp-linuxmusl-x64 sharp-libvips-linuxmusl-x64; do \
    test -f "$store/@img/$dependency/package.json" \
    && cp -RL "$store/@img/$dependency" "/runtime/node_modules/@img/$dependency"; \
  done \
  && rm -rf /runtime/node_modules/sharp/node_modules \
  && chmod -R a+rX,go-w /runtime/node_modules

FROM node:26-alpine AS runner

WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=build /repo/apps/sekai-viewer-neo/build ./build
COPY --from=build /runtime/node_modules ./node_modules

USER appuser
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

EXPOSE 3000
CMD ["node", "build"]
