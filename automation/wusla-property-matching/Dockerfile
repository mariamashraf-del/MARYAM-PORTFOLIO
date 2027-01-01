FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx tsc --noEmit && npm run build

FROM node:24-alpine AS app
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY db ./db
COPY shared ./shared
COPY server ./server
COPY sim ./sim
COPY --from=build /app/dist ./dist
USER node

FROM app AS tests
COPY tests ./tests
COPY eval ./eval
COPY scripts ./scripts
CMD ["sh", "-c", "node --test 'tests/unit/*.test.ts' && node --test --test-concurrency=1 'tests/e2e/*.test.ts'"]
