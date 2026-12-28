# =============================================================================
# WorkPulse Backend - Production Dockerfile (Multi-Stage Monorepo Build)
# Jalankan dari root repository: docker build -f backend/Dockerfile -t workpulse-backend .
# Architecture: Node.js 22 LTS Alpine (Slim, Secure, Non-Root)
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Dependencies & Compilation
# -----------------------------------------------------------------------------
FROM node:22-alpine AS builder

WORKDIR /app

# Dependensi build untuk modul native (seperti argon2 pada musl)
RUN apk add --no-cache python3 make g++

# Salin manifest workspace root & backend agar selalu sinkron dengan package-lock.json root
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json

# Pasang seluruh dependensi workspace backend (termasuk devDependencies untuk build & Prisma)
RUN npm ci --workspace=backend --include-workspace-root=false

# Salin skema Prisma & konfigurasi
COPY backend/prisma ./backend/prisma
COPY backend/prisma.config.ts ./backend/prisma.config.ts

# Bangkitkan Prisma Client 7
RUN npm --workspace=backend run prisma:generate

# Salin kode sumber backend & konfigurasi TypeScript
COPY backend/tsconfig.json backend/nest-cli.json ./backend/
COPY backend/src ./backend/src

# Kompilasi NestJS TypeScript ke backend/dist
RUN npm --workspace=backend run build

# Bersihkan devDependencies untuk memperkecil ukuran image produksi
RUN npm prune --omit=dev --workspace=backend

# -----------------------------------------------------------------------------
# Stage 2: Hardened Production Runtime
# -----------------------------------------------------------------------------
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV LOCAL_STORAGE_DIR=/app/uploads/workpulse-evidence

# Pasang dumb-init untuk penerusan sinyal SIGTERM (Graceful Shutdown)
RUN apk add --no-cache dumb-init

# Salin artefak produksi yang dibutuhkan
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/backend/package.json ./backend/package.json
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/prisma ./backend/prisma
COPY --from=builder /app/backend/prisma.config.ts ./backend/prisma.config.ts

# Siapkan direktori volume penyimpanan lokal & jalankan sebagai user non-root (node)
RUN mkdir -p /app/uploads/workpulse-evidence && chown -R node:node /app
USER node

WORKDIR /app/backend

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health/live || exit 1

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "dist/src/main.js"]
