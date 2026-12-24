FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir -p data && chown node:node data
COPY --from=build /app/dist ./dist
COPY server ./server
USER node
ENV HOST=0.0.0.0 PORT=3035 DB_PATH=/app/data/hub.sqlite
EXPOSE 3035
CMD ["node","server/index.mjs"]
