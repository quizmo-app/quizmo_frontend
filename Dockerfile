# syntax=docker/dockerfile:1.7

# Stage 1: Install dependencies and build static Vite bundle
FROM node:22.14-alpine3.21 AS builder

WORKDIR /app

# Copy lockfiles first for optimal layer caching
COPY package.json package-lock.json ./
RUN npm ci

# Copy application source and build
COPY . .

ARG VITE_API_MODE=http
ENV VITE_API_MODE=${VITE_API_MODE}

RUN npm run build

# Stage 2: Minimal non-root Nginx runtime (runs as UID 101 on port 8080)
FROM nginxinc/nginx-unprivileged:1.27.4-alpine AS runner

ENV BACKEND_URL=http://backend:8000 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER=^(BACKEND_URL|NGINX_LOCAL_RESOLVERS)$

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/health || exit 1
