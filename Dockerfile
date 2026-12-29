# ---------- Stage 1: build ----------
FROM node:24-alpine AS build
WORKDIR /app

# Package files first, so npm ci stays cached when only code changes
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- Stage 2: runtime ----------
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Production packages only: no TypeScript, Vitest, ESLint...
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Take only the compiled JS from stage 1, plus the migration files
COPY --from=build /app/dist ./dist
COPY drizzle ./drizzle

# Don't run as root
USER node

EXPOSE 3000
CMD ["node", "dist/server.js"]