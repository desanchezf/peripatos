import { apiFetch, apiPost } from "../api/client";

/* Fichero del design system común (design-system/frontend/apps/push.ts): lo copia design-system/sync.py.
 *
 * Notificaciones push de este navegador (backend: common/push.py, API /api/push/). El service worker (public/sw.js)
 * las muestra; aquí se pide el permiso y se da de alta o de baja la suscripción. iOS solo las permite con la app
 * añadida a la pantalla de inicio. */

export type PushSupport = "ok" | "unsupported" | "needs-install" | "no-worker";

/** La clave pública VAPID (base64url) como la quiere pushManager.subscribe. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function isIos(nav: Navigator = navigator): boolean {
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
}

function isStandalone(win: Window = window): boolean {
  return win.matchMedia?.("(display-mode: standalone)").matches || (win.navigator as { standalone?: boolean }).standalone === true;
}

export function pushSupport(win: Window = window): PushSupport {
  const nav = win.navigator;
  if (isIos(nav) && !isStandalone(win)) return "needs-install";
  if (!("serviceWorker" in nav) || !("PushManager" in win) || !("Notification" in win)) return "unsupported";
  return "ok";
}

/** El service worker registrado (solo en producción y con HTTPS: src/pwa.ts), o null. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await registration();
  return reg ? reg.pushManager.getSubscription() : null;
}

function asBody(subscription: PushSubscription) {
  const json = subscription.toJSON();
  return { endpoint: json.endpoint, keys: json.keys ?? {} };
}

/** Pide permiso, suscribe este navegador con la clave del servidor y lo da de alta. */
export async function subscribe(publicKey: string): Promise<PushSubscription> {
  const reg = await registration();
  if (!reg) throw new Error("Sin service worker: el push solo funciona con la app servida por HTTPS (no en `vite dev`).");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Las notificaciones están bloqueadas para esta app en el navegador.");
  const key = keyBytes(publicKey);
  let subscription = await reg.pushManager.getSubscription();
  // Una suscripción con otra clave (se cambió WEB_PUSH_VAPID_SECRET_KEY) ya no vale: se rehace.
  const current = subscription?.options.applicationServerKey;
  if (subscription && current && !sameKey(new Uint8Array(current), key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await apiPost("/api/push/subscriptions/", asBody(subscription));
  return subscription;
}

function sameKey(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/** Da de baja este navegador (en el servidor y en el navegador). */
export async function unsubscribe(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await apiFetch("/api/push/subscriptions/", { method: "DELETE", body: JSON.stringify({ endpoint: subscription.endpoint }) });
  await subscription.unsubscribe();
}

/** Al abrir la app: si este navegador ya tiene suscripción, se vuelve a dar de alta (el navegador puede haberla
 * renovado, o haber entrado otro usuario). Sin permiso o sin suscripción no hace nada. */
export async function syncSubscription(): Promise<void> {
  if (pushSupport() !== "ok" || Notification.permission !== "granted") return;
  try {
    const subscription = await currentSubscription();
    if (subscription) await apiPost("/api/push/subscriptions/", asBody(subscription));
  } catch {
    // Push sin configurar (503) o sin red: se intentará la próxima vez.
  }
}
