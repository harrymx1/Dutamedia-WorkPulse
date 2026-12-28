# =============================================================================
# WorkPulse Backend - Production Dockerfile (Multi-Stage Build)
# Kompatibel dengan Render (Root Directory: backend) & docker-compose.prod.yml
# Architecture: Node.js 22 LTS Alpine (Slim, Secure, Non-Root)
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Dependencies & Compilation
# -----------------------------------------------------------------------------
FROM node:22-alpine AS builder

WORKDIR /app

# Dependensi build untuk modul native (seperti argon2 pada musl)
RUN apk add --no-cache python3 make g++

# Salin manifest backend (tersinkronisasi penuh dengan backend/package-lock.json)
COPY package.json package-lock.json ./

# Pasang seluruh dependensi (termasuk devDependencies untuk build & Prisma)
RUN npm ci

# Salin skema Prisma & konfigurasi
COPY prisma ./prisma
COPY prisma.config.ts ./

# Bangkitkan Prisma Client 7
RUN npx prisma generate --schema prisma/schema.prisma

# Salin kode sumber & konfigurasi build
COPY tsconfig.json nest-cli.json ./
COPY src ./src

# Kompilasi NestJS TypeScript ke dist/
RUN npm run build

# Bersihkan devDependencies untuk memperkecil ukuran image produksi
RUN npm prune --omit=dev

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
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./

# Siapkan direktori volume penyimpanan lokal & jalankan sebagai user non-root (node)
RUN mkdir -p /app/uploads/workpulse-evidence && chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health/live || exit 1

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "dist/src/main.js"]
