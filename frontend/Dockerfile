FROM node:24.24.0-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json .node-version ./
RUN test "$(node -p 'process.versions.node')" = "$(cat .node-version)" \
    && npm ci

COPY index.html tsconfig.json vite.config.ts ./
COPY public/ public/
COPY src/ src/
RUN npm run build

FROM nginx:1.28-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
