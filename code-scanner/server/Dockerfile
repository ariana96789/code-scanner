# ── build stage ───────────────────────────────────────────────────────────
FROM node:20-alpine AS deps

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ── runtime stage ─────────────────────────────────────────────────────────
FROM node:20-alpine AS runner

# install git (required for simple-git to clone repos)
RUN apk add --no-cache git

# don't run as root
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules

COPY index.js ./
COPY src/ ./src/

RUN mkdir -p temp-repos && chown appuser:appgroup temp-repos

USER appuser

EXPOSE 5000

ENV NODE_ENV=production

CMD ["node", "index.js"]