# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npm run build

# nginx sin root, escuchando en 8080
FROM nginxinc/nginx-unprivileged:1.27-alpine
ENV BACKEND_URL=http://backend:8000 AUTH_MODE=oidc MAX_BODY_SIZE=32m
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --chmod=755 nginx/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
COPY --from=build /app/dist /usr/share/nginx/html
USER root
# chmod: los ficheros pueden llegar con permisos 600 (umask 077 en el host) y nginx no corre como root. No con
# COPY --chmod: daría también 644 a la carpeta templates/ que crea, y sin x no se puede entrar en ella.
RUN chown nginx /usr/share/nginx/html && chmod -R a+rX /usr/share/nginx/html /etc/nginx/templates \
    && rm -f /usr/share/nginx/html/config.js
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
