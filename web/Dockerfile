# Production image of the web app: the Astro Node server, which server-side-renders the pages
# on every request with content from the Strapi CMS. Build it from the repository root,
# because the pnpm lockfile and workspace live there: `pnpm build:web:image`
# (docker build -f web/Dockerfile .).

FROM node:26.15.1-alpine AS base

WORKDIR /app

# NOTE: keep the pnpm version here in sync with the "packageManager" field in package.json
RUN npm install -g --ignore-scripts pnpm@12.11.2

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY web/package.json ./web/

FROM base AS build

RUN pnpm install --frozen-lockfile --ignore-scripts --filter @familienservice/web

COPY web ./web
# Builds the server to dist/server/ and the static assets to dist/client/
RUN pnpm --filter @familienservice/web build

FROM base AS production-dependencies

RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter @familienservice/web

FROM node:26.15.1-alpine

ENV NODE_ENV=production
# The standalone server listens on HOST:PORT
ENV HOST=0.0.0.0
ENV PORT=3000

WORKDIR /app

# pnpm links web/node_modules to the packages in node_modules/.pnpm, so both keep their place
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=production-dependencies /app/web/node_modules ./web/node_modules
COPY --from=build /app/web/package.json ./web/
COPY --from=build /app/web/dist ./web/dist

WORKDIR /app/web

# Unprivileged user of the node base image. Setting it explicitly makes this visible to scanners
# like Sonar
USER node

EXPOSE 3000

CMD ["node", "dist/server/entry.mjs"]
