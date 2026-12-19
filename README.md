# Peripatos

> Learn while you walk. Learn while you work.

In ancient Athens, Aristotle's students learned by walking alongside him through the *peripatos*, the covered walkway of the Lyceum. Knowledge came from movement and conversation, not from sitting still.

**Peripatos** brings that idea to your workday. It reads your daily notes, detects the concepts you run into on the job, and turns them into a personal, living **syllabus**: explanations, hands-on coding labs, reading lists and spaced reviews, all built around what you actually do.

Your work is the curriculum.
## Puesta en marcha

Con [orq](../orq), desde `~/Documents/code`:

```sh
./orq up peripatos        # crea el .env con secretos aleatorios si no existe, arranca y espera a que esté sano
./orq seed peripatos      # superusuarios y grupos (initsetup; el entrypoint ya lo ejecuta)
```

Sin orq: `cp .env.example .env`, cambia todos los `changeme` y `cambiar-por-…`, y `docker compose up -d --build`.

| URL | Servicio |
|-----|----------|
| http://localhost:5179 | Frontal (Vite) |
| http://localhost:8006/admin/ | Django Admin (`david` / `MAIN_USER_PASS`) |
| http://localhost:3001 | Grafana, opcional: `./orq monitoring peripatos up` o `docker compose -f monitoring/docker-compose.yml --env-file .env up -d` (`GF_SECURITY_ADMIN_USER` / `GF_SECURITY_ADMIN_PASSWORD`) |

### Asistente: modelos locales o Claude

peripatos habla directamente con Ollama o con Anthropic.

- **Ollama** (nativo en el host; en un Mac usa la GPU): `ollama serve` y, en `.env`,
  `OLLAMA_BASE_URL=http://host.docker.internal:11434` (el valor del ejemplo y el de por defecto). Descarga un modelo
  que use herramientas: `ollama pull qwen2.5:7b`. Ya no hay Ollama en Docker.
- **Claude**: `ANTHROPIC_API_KEY=` en `.env`.
- **Sin ninguno**: la app funciona y el asistente no ofrece modelos.

Después, añade el modelo al catálogo desde **Asistente → ⚙ Configurar modelos** (lista los modelos que ya tiene Ollama).

Registro de uso: cada mensaje del asistente queda en el admin, en **Asistente → Peticiones al modelo**, con usuario,
proveedor, modelo, tokens, latencia y estado, y la conversación cifrada con `ASSISTANT_LOG_SECRET_KEY` (orq la genera;
guárdala con el `.env`, porque sin ella lo registrado no se puede leer). Cada usuario ve su uso en **Uso del
asistente**. Los prompts del asistente (sistema, reglas, sin herramientas) se editan en **Asistente → Prompts**, y se
pueden restaurar al texto del código.

### Contenido

Con un usuario staff, cada sección tiene sus formularios, sin pasar por el admin:

| Sección | Qué se puede hacer |
|---------|--------------------|
| Panel | Publicar y retirar avisos (**Gestionar**) |
| Lecturas | Subir PDF/EPUB (hasta 100 MB) o escribir el texto en Markdown; editar y borrar |
| Cuestionarios | Crear preguntas con sus respuestas y la explicación; editar sin perder los intentos |
| Laboratorios | Enunciado, teoría y fecha límite; revisar las entregas y dejar la revisión |
| Roadmap | Formaciones como secuencia de lecturas, cuestionarios y laboratorios |
| Trayectorias | Etapas y temas, enlazados a contenido o a recursos externos; borradores solo visibles para staff |
| Asistente | Catálogo de modelos de Claude y Ollama; uso del modelo en «Uso del asistente» |

### Producción

En `.env`:

```env
COMPOSE_PROFILES=production
DJANGO_ENV=production
DEBUG=0
ENTRYPOINT_SCRIPT=entrypoint.prod.sh
HTTP_PORT=80
SESSION_COOKIE_SECURE=1
CSRF_COOKIE_SECURE=1
ALLOWED_HOSTS=tudominio.com
CSRF_TRUSTED_ORIGINS=https://tudominio.com
```

`docker compose up -d --build`: nginx sirve el frontal compilado y pasa `/api` y `/admin` a gunicorn. Pon delante
un proxy con TLS.
