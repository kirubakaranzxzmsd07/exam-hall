# builds the pages
FROM node:24-slim AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build && npm prune --omit=dev

# the app gets only what it needs, a small image starts faster
FROM node:24-slim
WORKDIR /app
COPY --from=build /app ./

EXPOSE 4000
CMD ["node", "server/index.js"]
