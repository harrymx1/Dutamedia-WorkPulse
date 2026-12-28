# =============================================================================
# WorkPulse Frontend - Production Dockerfile (Multi-Stage Monorepo Build + Nginx)
# Jalankan dari root repository: docker build -f frontend/Dockerfile -t workpulse-frontend .
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Build Vite Static Bundle
# -----------------------------------------------------------------------------
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/package.json

RUN npm ci --workspace=frontend --include-workspace-root=false

COPY frontend ./frontend

# Bawaan '/api' agar diteruskan oleh Nginx reverse proxy pada domain yang sama (aman untuk SameSite=Strict)
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN npm --workspace=frontend run build

# -----------------------------------------------------------------------------
# Stage 2: Hardened Nginx Runtime
# -----------------------------------------------------------------------------
FROM nginx:1.27-alpine AS runner

COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/frontend/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:80/health/live || exit 1
