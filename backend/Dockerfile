FROM node:26.13.0-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig*.json nest-cli.json ./
COPY src ./src
COPY scripts/seed-demo.mjs scripts/demo-data.mjs scripts/demo-plan.mjs scripts/update-demo-hanoi.mjs ./scripts/
RUN npm run build

FROM node:26.13.0-bookworm-slim AS production-deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:26.13.0-bookworm-slim AS runtime
WORKDIR /app

COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY --from=build /app/scripts ./scripts
USER node
EXPOSE 3000
CMD ["/bin/sh", "-c", "./node_modules/.bin/typeorm migration:run -d dist/database/data-source.js && exec node dist/main.js"]