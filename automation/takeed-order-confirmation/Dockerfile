FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY logic ./logic
COPY services ./services
USER node
CMD ["node", "services/hub/main.ts"]
