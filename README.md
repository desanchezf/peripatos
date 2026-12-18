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
| http://localhost:5174 | Frontal (Vite) |
| http://localhost:8001/admin/ | Django Admin (`david` / `MAIN_USER_PASS`) |
| http://localhost:3001 | Grafana (`GF_SECURITY_ADMIN_USER` / `GF_SECURITY_ADMIN_PASSWORD`) |

### Asistente: modelos locales o Claude

peripatos habla directamente con Ollama o con Anthropic. No pasa por aduana.

- **Ollama en un Mac** (con GPU, recomendado): `ollama serve` en el host y, en `.env`,
  `OLLAMA_BASE_URL=http://host.docker.internal:11434` (el valor del ejemplo). Descarga un modelo que use
  herramientas: `ollama pull qwen2.5:7b`.
- **Ollama en contenedor** (Linux): `COMPOSE_PROFILES=local,ollama`, `OLLAMA_BASE_URL=http://ollama:11434` y
  `docker exec peripatos-ollama ollama pull qwen2.5:7b`. Solo puede salir a Internet para descargar modelos.
- **Claude**: `ANTHROPIC_API_KEY=` en `.env`.
- **Sin ninguno**: la app funciona y el asistente no ofrece modelos.

Después, añade el modelo al catálogo desde **Asistente → ⚙ Configurar modelos** (lista los modelos que ya tiene Ollama).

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
| Asistente | Catálogo de modelos de Claude y Ollama |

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
