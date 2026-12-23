FROM node:26.13.1-alpine3.24 AS build
WORKDIR /books
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=bind,from=ghcr.io/pnpm/pnpm:12.21.0-alpine,source=/opt/pnpm,target=/opt/pnpm \
    /opt/pnpm/pnpm install --frozen-lockfile
COPY eleventy.config.js vite.config.ts ./
COPY build/ build/
COPY src/ src/
RUN node_modules/.bin/eleventy && node_modules/.bin/vite build

FROM nginx:1.31.8-alpine

RUN sed -i 's/^worker_processes .*/worker_processes 1;/' /etc/nginx/nginx.conf \
  && grep -qx 'worker_processes 1;' /etc/nginx/nginx.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /books/dist/ /usr/share/nginx/html/

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://127.0.0.1/ || exit 1

EXPOSE 80
