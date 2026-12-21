# peripatos

Plataforma de formación: lecturas (PDF, EPUB o Markdown) con progreso, notas y marcadores; cuestionarios;
laboratorios con entrega y revisión; formaciones (roadmap) y trayectorias profesionales; avisos en el panel, y un
asistente que consulta tu progreso y guarda notas.

## Estructura

```
backend/    Django + DRF (generado desde django-project-template)
  peripatos/   perfil, asistente (mcp_tools.py), edición del catálogo y almacenamiento privado
  theory/      lecturas, progreso, notas y marcadores
  quizzes/     cuestionarios e intentos
  labs/        laboratorios y entregas
  roadmap/     formaciones y trayectorias
  dashboard/   panel y avisos
frontend/   React + Vite (generado desde frontend-template); las pantallas, en src/apps/peripatos/
docker-compose.yml, hub.yaml, .env.example
```

Para traer cambios de las plantillas:

```sh
copier update --trust -a .copier-answers.backend.yml
copier update --trust -a .copier-answers.frontend.yml
```

## Arrancar

Con [orq](../orq) desde `~/Documents/code`:

```sh
./orq up peripatos       # crea el .env con secretos aleatorios y espera a que esté sano
./orq users peripatos    # usuarios admin (superusuario) y david, con contraseña; activa el login
open http://localhost:5179
```

A mano: `cp .env.example .env && docker compose up -d --build` (su propio Postgres y Redis). Dentro del hub, como el
resto de apps de la plantilla: `platform` (`make provision APP=peripatos`, `make stack APP=peripatos`).

Tests:

```sh
cd backend && uv sync && DATABASE_URL=postgres://... uv run pytest
cd frontend && npm ci && npm run lint && npm run typecheck && npm test
```

## Usuarios y permisos

- El usuario es el `sub` del token (OIDC, login local con `AUTH_MODE=local` o `AUTH_DEV_SUB` en modo dev); lo suyo
  (progreso, notas, marcadores, intentos, entregas, trayectorias) se guarda con `owner_sub`.
- Crear y editar el catálogo (lecturas, cuestionarios, laboratorios, formaciones, trayectorias y avisos) y revisar
  entregas es de los administradores: grupo `OIDC_ADMIN_GROUP` del hub o superusuario local.

## Ficheros

Las lecturas y las entregas van en `PRIVATE_ROOT` (por defecto `media/private`, dentro del volumen `media` para que
entren en la copia de seguridad diaria). Solo se descargan por la API, con el token; `/media/private/` no se sirve
nunca.

## Asistente

La sección **Asistente** es el chat de la plantilla (Ollama del host). Las herramientas de Peripatos están en
`backend/peripatos/mcp_tools.py`: buscar y leer materiales, ver el progreso y crear o editar notas y marcadores. Los
modelos y los prompts se gestionan en el admin (Asistente).

## Variables de entorno

Todas están documentadas en [.env.example](.env.example). Además de las de la plantilla:

| Variable | Para qué |
|---|---|
| `PRIVATE_ROOT` | carpeta de lecturas y entregas (por defecto `MEDIA_ROOT/private`) |
