# PageVault production image.
#
# Two stages so the runtime image does not carry build tooling, and so the
# build has the dev dependencies it needs (vite, typescript) which a plain
# `npm ci --omit=dev` would strip before `react-router build` could run.

FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npx prisma generate && npm run build


FROM node:22-alpine AS runtime
RUN apk add --no-cache openssl
WORKDIR /app

ENV NODE_ENV=production
EXPOSE 3000

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY --from=build /app/build ./build
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma ./node_modules/@prisma
COPY prisma ./prisma
COPY app ./app
COPY public ./public
COPY scripts ./scripts

# scripts/boot.mjs runs migrations and the entitlement seed, then starts the
# server. Migrations are idempotent and the seed upserts, so restarts are safe.
# Everything the runtime needs is copied above — miss one and the container
# dies at start with MODULE_NOT_FOUND.
CMD ["npm", "run", "docker-start"]
