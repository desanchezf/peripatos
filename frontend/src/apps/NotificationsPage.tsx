import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCheck, CircleAlert, CircleCheck, Info, RefreshCw, TriangleAlert } from "lucide-react";

import { APP_BASE } from "../app.config";
import { apiErrorMessage, apiGet, apiPost } from "../api/client";
import { Button, Card, PageHeader } from "../components";
import "./NotificationsPage.css";

/* Fichero del design system común (design-system/frontend/apps/NotificationsPage.tsx): lo copia design-system/sync.py.
 *
 * Sección «Notificaciones»: lo que hacen las tareas periódicas (backend: common/notifications.py, API
 * /api/notifications/). A la izquierda la lista, a la derecha el detalle de la que se pulsa (y se marca leída). */

export type NotificationLevel = "info" | "success" | "warn" | "error";

export interface NotificationRow {
  id: string;
  source: string;
  level: NotificationLevel;
  title: string;
  summary?: string;
  created_at: string;
  read: boolean;
  link: string;
}

interface NotificationDetail extends NotificationRow {
  message: string;
  data: Record<string, unknown>;
  read_at: string | null;
}

interface Page {
  items: NotificationRow[];
  unread: number;
  next_before: string | null;
}

const LEVEL = {
  info: { icon: Info, label: "Información" },
  success: { icon: CircleCheck, label: "Correcto" },
  warn: { icon: TriangleAlert, label: "Atención" },
  error: { icon: CircleAlert, label: "Error" },
} as const;

const when = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Un enlace guardado como «avisos» va dentro de la app; uno que empieza por «/» se respeta. */
const href = (link: string) => (link.startsWith("/") ? link : `${APP_BASE}/${link}`);

function query(params: { unread: boolean; q: string; before?: string | null }) {
  const search = new URLSearchParams();
  if (params.unread) search.set("unread", "1");
  if (params.q.trim()) search.set("q", params.q.trim());
  if (params.before) search.set("before", params.before);
  const text = search.toString();
  return `/api/notifications/${text ? `?${text}` : ""}`;
}

function LevelIcon({ level }: { level: NotificationLevel }) {
  const { icon: Icon, label } = LEVEL[level] ?? LEVEL.info;
  return (
    <span className={`ah-notif__level ah-notif__level--${level}`} title={label}>
      <Icon size={16} aria-label={label} />
    </span>
  );
}

function Detail({ id, onRead }: { id: string; onRead: (id: string) => void }) {
  const [detail, setDetail] = useState<NotificationDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setDetail(null);
    setError("");
    apiGet<NotificationDetail>(`/api/notifications/${id}/`)
      .then((found) => {
        if (!alive) return;
        setDetail(found);
        if (!found.read) apiPost(`/api/notifications/${id}/read/`).then(() => alive && onRead(id)).catch(() => {});
      })
      .catch((err: unknown) => alive && setError(apiErrorMessage(err)));
    return () => {
      alive = false;
    };
  }, [id, onRead]);

  if (error) return <p className="ah-notif__error" role="alert">{error}</p>;
  if (!detail) return <p className="ah-notif__muted">Cargando…</p>;
  const data = Object.entries(detail.data ?? {});
  return (
    <article className="ah-notif__detail" aria-label="Detalle de la notificación">
      <header className="ah-notif__detail-head">
        <LevelIcon level={detail.level} />
        <div>
          <h2>{detail.title}</h2>
          <p className="ah-notif__muted">{detail.source} · {when(detail.created_at)}</p>
        </div>
      </header>
      {detail.message ? <pre className="ah-notif__message">{detail.message}</pre> : <p className="ah-notif__muted">Sin más detalle.</p>}
      {detail.link && <Link className="ah-notif__link" to={href(detail.link)}>Ir a la pantalla relacionada</Link>}
      {data.length > 0 && (
        <details className="ah-notif__data">
          <summary>Datos de la ejecución</summary>
          <dl>
            {data.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{typeof value === "object" ? <pre>{JSON.stringify(value, null, 2)}</pre> : String(value)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </article>
  );
}

export function NotificationsPage({ title = "Notificaciones", subtitle = "Lo que hacen las tareas periódicas: copias, avisos, generaciones y errores." }: { title?: string; subtitle?: string }) {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unread, setUnread] = useState(0);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (before: string | null = null) => {
    setLoading(true);
    setError("");
    try {
      const page = await apiGet<Page>(query({ unread: onlyUnread, q: search, before }));
      setItems((current) => (before ? [...current, ...page.items] : page.items));
      setUnread(page.unread);
      setNextBefore(page.next_before);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [onlyUnread, search]);

  // Al cambiar los filtros se vuelve a la primera página (la búsqueda espera a que se deje de escribir)
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search]);

  const onRead = useCallback((id: string) => {
    setItems((current) => current.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnread((count) => Math.max(0, count - 1));
  }, []);

  const readAll = async () => {
    try {
      await apiPost("/api/notifications/read-all/");
      setItems((current) => current.map((n) => ({ ...n, read: true })));
      setUnread(0);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <div className="ah-notif__bar">
        <input
          className="ah-notif__search" type="search" placeholder="Buscar" aria-label="Buscar notificaciones"
          value={search} onChange={(e) => setSearch(e.target.value)}
        />
        <label className="ah-notif__check">
          <input type="checkbox" checked={onlyUnread} onChange={(e) => setOnlyUnread(e.target.checked)} />
          Solo sin leer <span className="ah-notif__count">{unread}</span>
        </label>
        <Button variant="ghost" onClick={() => void load()} disabled={loading}><RefreshCw size={16} /> Actualizar</Button>
        <Button variant="ghost" onClick={() => void readAll()} disabled={unread === 0}><CheckCheck size={16} /> Marcar todo leído</Button>
      </div>
      {error && <p className="ah-notif__error" role="alert">{error}</p>}
      <div className="ah-notif">
        <Card className="ah-notif__list-card">
          {items.length === 0 && !loading && (
            <p className="ah-notif__muted">{search || onlyUnread ? "Ninguna notificación con ese filtro." : "Aún no hay notificaciones."}</p>
          )}
          <ul className="ah-notif__list">
            {items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  className={["ah-notif__item", !n.read && "is-unread", selected === n.id && "is-selected"].filter(Boolean).join(" ")}
                  aria-current={selected === n.id || undefined}
                  onClick={() => setSelected(n.id)}
                >
                  <LevelIcon level={n.level} />
                  <span className="ah-notif__item-body">
                    <span className="ah-notif__item-title">{n.title}</span>
                    <span className="ah-notif__muted">{n.source} · {when(n.created_at)}</span>
                  </span>
                  {!n.read && <span className="ah-notif__dot" aria-label="Sin leer" />}
                </button>
              </li>
            ))}
          </ul>
          {loading && <p className="ah-notif__muted">Cargando…</p>}
          {nextBefore && !loading && (
            <Button variant="ghost" className="ah-notif__more" onClick={() => void load(nextBefore)}>Cargar más</Button>
          )}
        </Card>
        <Card className="ah-notif__detail-card">
          {selected ? <Detail id={selected} onRead={onRead} /> : <p className="ah-notif__muted">Elige una notificación para ver su detalle.</p>}
        </Card>
      </div>
    </>
  );
}

export default NotificationsPage;
