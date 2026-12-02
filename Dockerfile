FROM node:26.14.0-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS build

ENV NPM_CONFIG_UPDATE_NOTIFIER=false

WORKDIR /app
RUN npm install -g npm@12.2.3 && npm cache clean --force
COPY package.json package-lock.json ./
RUN npm ci

COPY index.html playwright.config.ts tsconfig*.json vite.config.ts ./
COPY public ./public
COPY server ./server
COPY shared ./shared
COPY src ./src
COPY e2e/*.ts ./e2e/
COPY scripts/*.ts scripts/copy-migrations.js scripts/check-frontend-bundle.js ./scripts/
RUN npm run build

FROM build AS production-deps

RUN rm -rf node_modules && npm ci --omit=dev && npm cache clean --force
RUN mkdir -p /runtime-layout/data /runtime-layout/backups && \
    chown -R 1000:1000 /runtime-layout

FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:077050cf9333a4f9e51239fa2d51edb4cb1d31047eb23bfc428a2b33218ddb98 AS runtime

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_PATH=/data/app.sqlite \
    BACKUP_DIR=/backups \
    TMPDIR=/tmp \
    HOME=/tmp \
    XDG_CACHE_HOME=/tmp/.cache \
    LOG_LEVEL=info

WORKDIR /app
COPY --chown=1000:1000 package.json package-lock.json ./
COPY --from=production-deps --chown=1000:1000 /app/node_modules ./node_modules

COPY --from=build --chown=1000:1000 /app/dist ./dist
COPY --from=build --chown=1000:1000 /app/dist-server ./dist-server
COPY --chown=1000:1000 scripts/backup.js scripts/restore-check.js scripts/healthcheck.js scripts/runtime-verify.js ./scripts/
COPY --from=production-deps --chown=1000:1000 /runtime-layout/data /data
COPY --from=production-deps --chown=1000:1000 /runtime-layout/backups /backups

USER 1000:1000

EXPOSE 3000
VOLUME ["/data", "/backups"]

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD ["/nodejs/bin/node", "scripts/healthcheck.js"]

CMD ["dist-server/server/index.js"]
