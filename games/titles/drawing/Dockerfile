FROM node:26.13.1-alpine3.24 AS build

WORKDIR /games

COPY . .
RUN --mount=type=bind,from=ghcr.io/pnpm/pnpm:12.21.0-alpine,source=/opt/pnpm,target=/opt/pnpm \
  /opt/pnpm/pnpm install --frozen-lockfile --include-workspace-root --filter @whenparty/drawing... \
  && /opt/pnpm/pnpm --filter @whenparty/drawing build

FROM nginx:1.31.8-alpine

RUN sed -i 's/^worker_processes .*/worker_processes 1;/' /etc/nginx/nginx.conf \
  && grep -qx 'worker_processes 1;' /etc/nginx/nginx.conf

COPY titles/drawing/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /games/titles/drawing/dist/ /usr/share/nginx/html/

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1/ || exit 1

EXPOSE 80
