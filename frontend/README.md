# Peripatos — frontend

React 19 + Vite + Tailwind 4, generado desde [frontend-template](https://github.com/desanchezf/frontend-template).
Para traer cambios de la plantilla, desde la raíz del repo: `copier update -a .copier-answers.frontend.yml`.

```sh
npm install
npm run dev        # http://localhost:5173 (sin login: public/config.js usa authMode "dev"; /api va a localhost:8000)
npm run lint && npm run typecheck && npm test && npm run build
```

| Ruta | Qué hay |
|---|---|
| `src/apps/peripatos/` | pantallas de la app y sus secciones (`sections.ts`); rutas en `src/App.tsx` |
| `src/apps/AppShell.tsx` | cabecera, barra lateral y selector de tema |
| `src/auth/` | login OIDC (Authorization Code + PKCE) contra Authentik con `oidc-client-ts`, o local (`AUTH_MODE=local`: formulario de usuario y contraseña, `LoginForm.tsx`) |
| `src/api/` | cliente de la API (`Authorization: Bearer`) y hooks `useApiList` / `useApiOne` |
| `src/theme/` | **valores** de la app: `tokens.css` (paletas, radios, tipografía, sombras), `palettes.ts`, `fonts.ts`, `typography.css`, `identity.css` |
| `src/theming/` | **mecanismo**: `ThemeProvider`, `ThemeSwitcher`, mapeo a Tailwind (`tailwind.css`) y el contrato de tokens (`contract.json`) |
| `src/components/ui/` | componentes base (Card, Button, Field, StatCard, Dashboard...): solo consumen tokens |
| `src/pwa.ts`, `public/sw.js`, `public/manifest.webmanifest` | WebApp: service worker (solo en producción y con HTTPS; guarda el HTML, `/assets/`, iconos y `config.js`; `/api`, `/admin`, `/static`, `/media` y `/oidc` siempre a la red), color de la barra de estado y manifest con los iconos `icon-*.png` del design system |
| `src/config.ts` | configuración de runtime (`/config.js`, que escribe nginx desde OIDC_ISSUER, OIDC_CLIENT_ID y AUTH_MODE) |

## Theming: estructura y estilo separados

Tres capas, cada una en su sitio:

1. **Mecanismo** (`src/theming/`, de la plantilla): los tokens son variables CSS que cambian con
   `<html data-palette="…" data-mode="light|dark" data-app="peripatos">`; `useAppTheme` fija esos atributos y el
   selector cambia de paleta en caliente, sin recargar.
2. **Componentes base** (`src/components/ui/`, de la plantilla): solo usan `var(--token)` o las clases de Tailwind
   mapeadas a tokens (`bg-surface`, `text-ink-muted`, `rounded-card`…). La app no los modifica.
3. **Valores** (`src/theme/`, de la app): `tokens.css` define todos los tokens de `src/theming/contract.json` en cada
   paleta y modo. `copier update` no toca `src/theme/` (`_skip_if_exists`).

Fuera de `src/theme/` no se escribe ningún valor de estilo: ni colores (hex, `rgb()`, nombres), ni `font-family`, ni
radios, ni `fontSize`/`borderRadius` en línea, ni clases de la paleta de Tailwind (`bg-red-500`) o valores
arbitrarios (`text-[13px]`). Si falta un token, se añade a `src/theme/tokens.css` (en todas las paletas si es de
color). `npm run lint` lo comprueba (`scripts/check-theming.mjs`) y CI lo ejecuta; una línea con un comentario
`theming-ignore` se salta, para una ilustración y con el motivo.

La imagen Docker sirve el build con nginx (puerto 8080) y reenvía `/api`, `/admin`, `/static`, `/media` y `/oidc`
a `BACKEND_URL`.
