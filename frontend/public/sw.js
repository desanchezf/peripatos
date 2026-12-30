/* Service worker de la WebApp (lo registra src/pwa.ts).
 *
 * Guarda solo la app: el HTML, los JS y CSS de /assets/ (con hash: no cambian), los iconos y config.js. Sin red,
 * abre la última versión guardada. La API, el admin, el login, los estáticos de Django y los ficheros de los usuarios
 * van siempre a la red y no se guardan nunca: en la caché no hay datos de nadie.
 */
const CACHE = "app-v1";
const NETWORK_ONLY = /^\/(api|admin|static|media|oidc)\//;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

/** Red primero; si responde bien, se guarda (bajo `key`); sin red, lo guardado. */
async function networkFirst(request, key = request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(key, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(key);
    if (cached) return cached;
    throw error;
  }
}

/** Lo guardado primero (los ficheros de /assets/ llevan hash en el nombre: nunca cambian). */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || NETWORK_ONLY.test(url.pathname)) return;

  if (request.mode === "navigate") {
    // Todas las rutas de la app sirven el mismo index.html (SPA): se guarda una sola copia.
    event.respondWith(networkFirst(request, "/index.html"));
  } else if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});
