# peripatos

Plataforma de formación: lecturas (PDF, EPUB o Markdown) con progreso, notas y marcadores; cuestionarios;
laboratorios; formaciones (roadmap); cuestionarios, laboratorios y formaciones generados con el LLM a partir de un
material; avisos y notificaciones, y un asistente que lee los materiales, consulta tu progreso y guarda notas.

## Estructura

```
backend/    Django + DRF (generado desde django-project-template)
  peripatos/   perfil, asistente (mcp_tools.py), edición del catálogo y almacenamiento privado
  theory/      lecturas, progreso, notas y marcadores
  quizzes/     cuestionarios e intentos
  labs/        laboratorios (enunciado descargable y «hecho»)
  roadmap/     formaciones
  generation/  generación con el LLM (cuestionarios, laboratorios y formaciones), en el worker de Celery
  dashboard/   dashboard y avisos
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
  (progreso, notas, marcadores, intentos y laboratorios hechos) se guarda con `owner_sub`.
- Crear y editar el catálogo (lecturas, cuestionarios, laboratorios y formaciones) y generar contenido con el LLM es
  de staff: grupo `OIDC_STAFF_GROUP` del hub (`hub-staff`), `ensure_user --staff` o administrador (grupo
  `OIDC_ADMIN_GROUP` o superusuario local, que además entra en el admin de Django).

## Lecturas

- **Lista:** tarjetas con miniatura (la primera página del PDF o la portada del EPUB, generada la primera vez) en
  cuadrícula, agrupadas en seguir leyendo, pendientes y terminadas, con un buscador que no distingue mayúsculas ni
  acentos.
- **Nueva lectura:** «Cargar ficheros» (o arrastrarlos): una tarjeta por fichero con título y tipo, y «Guardar todo».
  Un `.md` se guarda como contenido; al editar una lectura, un `.md` sustituye el contenido.
- **Lector:** PDF página a página o continuo (las páginas una tras otra, dibujadas solo cerca de la vista; se recuerda
  el modo elegido). En EPUB, el tema claro u oscuro llega al libro.

## Generación con el LLM

Desde los editores, a partir de un material (y un capítulo) o de un área: cuestionarios (número de preguntas, nivel,
indicaciones), laboratorios y formaciones. Se hace en el worker (`generation.GenerationJob`) y lo generado se guarda
con los serializadores de los editores y se abre en el editor para revisarlo. Los laboratorios no tienen entregas ni
fecha límite: se descarga el enunciado (`.md`) y se marca como hecho, que cuenta para la formación.

## Ficheros

Las lecturas van en `PRIVATE_ROOT` (por defecto `media/private`, dentro del volumen `media` para que
entren en la copia de seguridad diaria). Solo se descargan por la API, con el token; `/media/private/` no se sirve
nunca.

## Asistente

La sección **Asistente** es el chat de la plantilla (Ollama del host). Las herramientas de Peripatos están en
`backend/peripatos/mcp_tools.py`: buscar materiales, ver su índice, buscar dentro y leerlos por capítulos o páginas
(también PDF y EPUB, con el texto extraído y cacheado), ver el progreso y crear o editar notas y marcadores. Pestañas
Chat, Conversaciones (guardadas por usuario: retomarlas, buscar, renombrar y borrar) y Uso, con adjuntos (imágenes,
PDF, Word y texto). Los modelos y los prompts se gestionan en el admin (Asistente).

## Avisos y notificaciones

- **Avisos** (sección «Avisos»): los escribe el LLM con tus datos de la app, una vez al día por defecto; cada usuario elige
  su cadencia (de minutos a semanas) y tiene «Generar ahora». Se fija en lecturas empezadas que llevan días sin avanzar, cuestionarios con nota baja, laboratorios sin hacer y formaciones con la fecha objetivo cerca o pasada. Cada aviso enlaza a su pantalla y se
  puede descartar; los descartados no vuelven mientras no cambie nada. Antes de enseñarlos se quitan los que el modelo
  escribe aunque sus reglas lo prohíben: los que solo hablan de fechas a más de 30 días, los de algo ya hecho y los que
  se contradicen (un título «vencido» con todas las fechas en el futuro). Código común: `common/notices.py`; lo propio
  de la app, `notices.configure(...)` en `mcp_tools.py`.
- **Notificaciones** (debajo de «Avisos»): lo que hacen las tareas periódicas (la copia de seguridad, los avisos y las
  propias de la app), con su detalle al pulsar; búsqueda, solo sin leer, marcar todo como leído y cargar más. API
  `/api/notifications/`; una tarea deja constancia con `common.notifications.notify(origen, título, mensaje)`.


## Datos y privacidad

**Qué se guarda.** Postgres de la app y, las imágenes y adjuntos, en MinIO o en el volumen `media`; todo en el Mac.

| Datos | Sensibilidad |
|---|---|
| Progreso de lectura, marcadores, notas, intentos de cuestionarios, laboratorios hechos | Media |
| Materiales, cuestionarios, laboratorios y formaciones (compartido) | Baja |

**Qué sale de la máquina.**

| Servicio | Qué recibe | Notas |
|---|---|---|
| Ollama (`OLLAMA_URL`) | prompts del asistente, avisos y tareas de IA con tus datos | en el propio Mac: no sale nada |
| Copia de seguridad (`DATA_BACKUP_*`) | toda la base de datos y los ficheros | cifrada con age antes de salir (carpeta data-backup y, si se configura, un repo privado de GitHub) |
| Servicios de push (Apple, Google, Mozilla) | la notificación, cifrada de extremo a extremo (RFC 8291), y el endpoint del dispositivo | por defecto sin contenido: solo «Nueva notificación: <origen>» |
| Authentik (platform) | nombre, email y grupos de tu cuenta | en el Mac (stack de platform) |
| Loki y Prometheus (platform) | logs (usuario, ruta, código, IP) y métricas de uso | en el Mac; 30 días |

**Cuánto se guarda.** Tus datos (lo que creas en la app) no caducan: están hasta que los borras. Lo que es registro se
borra solo cada noche (`common/retention.py`, tarea `apply_retention` a las 4:40):

| Qué | Plazo | Variable |
|---|---|---|
| Registro de auditoría (quién, qué, sobre qué, cuándo, IP) | 365 días | `AUDIT_RETENTION_DAYS` |
| Notificaciones de las tareas y avisos descartados | 90 días | `NOTIFICATION_RETENTION_DAYS` |
| Registro de uso del asistente (`LLMRequest`) | 90 días | `LLM_REQUEST_RETENTION_DAYS` |
| Dispositivos push que no reciben nada | 60 días | `PUSH_STALE_DAYS` |
| Logs (Loki) y métricas (Prometheus) | 30 días | platform |

`0` en cualquiera de las variables: se conserva siempre.

**Tus datos.** En «Mi cuenta» (pulsando tu nombre arriba) ves tu actividad y qué hay guardado tuyo, y descargas todo
en un JSON («Descargar mis datos», `GET /api/me/export/`; queda en la auditoría). Entran el perfil, todas las filas con
tu `owner_sub` y lo que cuelga de ellas; no entran los secretos (claves de los dispositivos push ni campos de tokens o
contraseñas) ni lo compartido. Borrar todo lo de un usuario lo hace un administrador, con copia de seguridad antes:
`python manage.py user_data count|export|delete --sub <sub>` (`delete` pide `--yes`; la auditoría se queda).

**Auditoría.** Cada escritura (API, admin, MCP), cada login (bien o mal) y cada exportación queda en `AuditEvent`, sin
el cuerpo de la petición. Las lecturas no se guardan en la base de datos: dejan una línea de log (`common.usage`).
Grafana: dashboard «Uso y auditoría» y la alerta «Logins fallidos».

## Variables de entorno

Todas están documentadas en [.env.example](.env.example). Además de las de la plantilla:

| Variable | Para qué |
|---|---|
| `PRIVATE_ROOT` | carpeta de las lecturas y sus miniaturas (por defecto `MEDIA_ROOT/private`) |
| `OIDC_STAFF_GROUP` | grupo del hub de los usuarios staff (por defecto `hub-staff`) |
| `MAX_BODY_SIZE` | tamaño máximo de una subida en el nginx del frontend (por defecto `32m`); por encima, el error se explica en castellano |
