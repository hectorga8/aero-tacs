# Etapa 1: Construcción (compila la API y el script de seed)
FROM node:22-bookworm-slim AS builder

WORKDIR /app

# Copiamos primero los manifiestos para aprovechar la caché de capas de Docker
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

COPY tsconfig.json tsconfig.seed.json ./
COPY prisma ./prisma
COPY src ./src

# Generamos Prisma Client, compilamos src/ -> dist/ y prisma/seed.ts -> dist-seed/
RUN pnpm prisma:generate \
 && pnpm build \
 && pnpm exec tsc -p tsconfig.seed.json \
 && node -e "const fs = require('node:fs'); fs.writeFileSync('dist-seed/seed.js', \"import './prisma/seed.js';\\n\");"

# Etapa 2: Imagen final ligera de producción
FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NODE_OPTIONS=--max-old-space-size=256

# Prisma necesita OpenSSL en Debian slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack enable \
 && pnpm install --prod --frozen-lockfile \
 && pnpm store prune

COPY prisma ./prisma
RUN pnpm exec prisma generate

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-seed ./dist-seed

RUN chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# En producción, el seed (node dist-seed/seed.js) se ejecuta SOLO manualmente y una única vez.
CMD ["sh", "-c", "node ./node_modules/prisma/build/index.js migrate deploy && exec node dist/index.js"]
