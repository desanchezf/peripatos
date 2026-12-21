#!/bin/sh
# Escribe /config.js con la configuración de runtime del frontend (ver src/config.ts).
set -eu
json_escape() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }
cat > /usr/share/nginx/html/config.js <<JS
window.__APP_CONFIG__ = {
  authMode: "$(json_escape "${AUTH_MODE:-oidc}")",
  oidcIssuer: "$(json_escape "${OIDC_ISSUER:-}")",
  oidcClientId: "$(json_escape "${OIDC_CLIENT_ID:-}")"
};
JS
