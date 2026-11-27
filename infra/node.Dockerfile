# Imagem dos serviços Node da Telinha que rodam com tsx: gateway, bot e as
# migrações do banco. Contexto de build: a raiz do monorepo.
# O serviço escolhe o que roda pelo `command` no docker-compose.yml.
FROM node:22-alpine
RUN corepack enable
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/gateway/package.json apps/gateway/
COPY apps/bot/package.json apps/bot/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile \
  --filter "@telinha/gateway..." --filter "@telinha/bot..." --filter "@telinha/db..."

COPY packages/shared packages/shared
COPY packages/db packages/db
COPY apps/gateway apps/gateway
COPY apps/bot apps/bot

ENV NODE_ENV=production
USER node
