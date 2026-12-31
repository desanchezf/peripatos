import { useCallback, useEffect, useState } from "react";
import { BellOff, BellRing, Download, RefreshCw, Send, Trash2 } from "lucide-react";

import { APP_TITLE } from "../app.config";
import { apiDownload, apiErrorMessage, apiFetch, apiGet } from "../api/client";
import { Button, Card, FieldShell, PageHeader, TimeInput } from "../components";
import { currentSubscription, pushSupport, subscribe, unsubscribe } from "./push";
import "./AccountPage.css";

/* Fichero del design system común (design-system/frontend/apps/AccountPage.tsx): lo copia design-system/sync.py.
 *
 * «Mi cuenta» (se llega pulsando el nombre de usuario en la cabecera): las notificaciones push de este y otros
 * dispositivos (API /api/push/), lo que ha hecho el usuario en la app (auditoría, /api/me/activity/) y sus datos
 * (/api/me/data/ y la descarga /api/me/export/). */

interface PushSettings {
  mode: string;
  preview: boolean;
  quiet_start: string | null;
  quiet_end: string | null;
}

interface PushState {
  enabled: boolean;
  public_key: string;
  settings: PushSettings;
  modes: { value: string; label: string }[];
  devices: { id: number; device: string; endpoint: string; created_at: string; last_success_at: string | null }[];
}

interface ActivityEvent {
  id: number;
  created_at: string;
  action: string;
  action_label: string;
  channel: string;
  method: string;
  path: string;
  resource: string;
  object_id: string;
  status: number | null;
  ip: string | null;
  actor_name?: string;
  actor_sub?: string;
}

interface ActivityPage {
  items: ActivityEvent[];
  next_before: string | null;
  actions: { value: string; label: string }[];
  is_admin: boolean;
}

interface DataSummary {
  counts: Record<string, number>;
  retention_days: Record<string, number>;
}

const RETENTION_LABEL: Record<string, string> = {
  AUDIT_RETENTION_DAYS: "Registro de actividad",
  NOTIFICATION_RETENTION_DAYS: "Notificaciones y avisos descartados",
  LLM_REQUEST_RETENTION_DAYS: "Registro de uso del asistente",
  PUSH_STALE_DAYS: "Dispositivos push sin uso",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

const hhmm = (value: string | null) => (value ? value.slice(0, 5) : "");

function PushCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [form, setForm] = useState<PushSettings | null>(null);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const support = pushSupport();

  const apply = useCallback((next: PushState) => {
    setState(next);
    setForm(next.settings);
  }, []);

  useEffect(() => {
    apiGet<PushState>("/api/push/").then(apply).catch((err: unknown) => setError(apiErrorMessage(err)));
    if (support === "ok") currentSubscription().then((s) => setEndpoint(s?.endpoint ?? null)).catch(() => {});
  }, [apply, support]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error && !("status" in err) ? err.message : apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const enable = () => run(async () => {
    if (!state) return;
    const subscription = await subscribe(state.public_key);
    setEndpoint(subscription.endpoint);
    apply(await apiGet<PushState>("/api/push/"));
    setMessage("Este dispositivo recibirá las notificaciones.");
  });

  const disable = () => run(async () => {
    await unsubscribe();
    setEndpoint(null);
    apply(await apiGet<PushState>("/api/push/"));
  });

  const test = () => run(async () => {
    const result = await apiFetch<{ sent: number; failed: number; dropped: number }>("/api/push/test/", { method: "POST" });
    setMessage(result.sent ? `Enviada a ${result.sent} dispositivo(s).` : "No hay dispositivos que la reciban.");
  });

  const save = () => run(async () => {
    if (!form) return;
    const body = { ...form, quiet_start: form.quiet_start || null, quiet_end: form.quiet_end || null };
    apply(await apiFetch<PushState>("/api/push/settings/", { method: "PUT", body: JSON.stringify(body) }));
    setMessage("Preferencias guardadas.");
  });

  const remove = (id: number) => run(async () => {
    const device = state?.devices.find((d) => d.id === id);
    apply(await apiFetch<PushState>(`/api/push/subscriptions/?id=${id}`, { method: "DELETE" }));
    if (device && device.endpoint === endpoint) {
      await (await currentSubscription())?.unsubscribe();
      setEndpoint(null);
    }
  });

  if (!state || !form) {
    return <Card className="ah-account__card"><h2>Notificaciones push</h2>{error ? <p className="ah-account__error" role="alert">{error}</p> : <p className="ah-account__muted">Cargando…</p>}</Card>;
  }
  const subscribed = Boolean(endpoint && state.devices.some((d) => d.endpoint === endpoint));

  return (
    <Card className="ah-account__card">
      <h2>Notificaciones push</h2>
      <p className="ah-account__muted">Avisos en el móvil o el ordenador cuando una tarea termina, falla o hay un aviso nuevo, aunque la app esté cerrada.</p>
      {!state.enabled ? (
        <p className="ah-account__muted">El servidor no tiene push configurado (WEB_PUSH_VAPID_SECRET_KEY en el .env).</p>
      ) : support === "needs-install" ? (
        <p className="ah-account__muted">En iPhone y iPad el push solo funciona con la app en la pantalla de inicio: Compartir → «Añadir a pantalla de inicio», y ábrela desde ahí.</p>
      ) : support === "unsupported" ? (
        <p className="ah-account__muted">Este navegador no admite notificaciones push.</p>
      ) : (
        <div className="ah-account__actions">
          {subscribed ? (
            <Button variant="ghost" onClick={() => void disable()} disabled={busy}><BellOff size={16} /> Desactivar en este dispositivo</Button>
          ) : (
            <Button onClick={() => void enable()} disabled={busy}><BellRing size={16} /> Activar en este dispositivo</Button>
          )}
          <Button variant="ghost" onClick={() => void test()} disabled={busy || state.devices.length === 0}><Send size={16} /> Enviar una de prueba</Button>
        </div>
      )}
      {message && <p className="ah-account__ok" role="status">{message}</p>}
      {error && <p className="ah-account__error" role="alert">{error}</p>}

      <form className="ah-account__form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <FieldShell id="push-mode" label="Qué se envía">
          <select id="push-mode" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
            {state.modes.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </FieldShell>
        <FieldShell id="push-quiet-start" label="Silencio desde">
          <TimeInput id="push-quiet-start" value={hhmm(form.quiet_start)} onChange={(v) => setForm({ ...form, quiet_start: v || null })} />
        </FieldShell>
        <FieldShell id="push-quiet-end" label="Silencio hasta">
          <TimeInput id="push-quiet-end" value={hhmm(form.quiet_end)} onChange={(v) => setForm({ ...form, quiet_end: v || null })} />
        </FieldShell>
        <label className="ah-account__check">
          <input type="checkbox" checked={form.preview} onChange={(e) => setForm({ ...form, preview: e.target.checked })} />
          Mostrar el contenido en la notificación (si no, solo «{APP_TITLE}: nueva notificación», que es lo que se ve con el móvil bloqueado)
        </label>
        <div><Button type="submit" disabled={busy}>Guardar preferencias</Button></div>
      </form>

      <h3>Dispositivos</h3>
      {state.devices.length === 0 ? (
        <p className="ah-account__muted">Ninguno.</p>
      ) : (
        <ul className="ah-account__list">
          {state.devices.map((d) => (
            <li key={d.id}>
              <span>
                {d.device || "Dispositivo"}{d.endpoint === endpoint && " (este)"}
                <span className="ah-account__muted"> · alta {when(d.created_at)}{d.last_success_at ? ` · último envío ${when(d.last_success_at)}` : ""}</span>
              </span>
              <Button variant="ghost" onClick={() => void remove(d.id)} disabled={busy} aria-label={`Quitar ${d.device}`}><Trash2 size={16} /></Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ActivityCard() {
  const [page, setPage] = useState<ActivityPage | null>(null);
  const [items, setItems] = useState<ActivityEvent[]>([]);
  const [everyone, setEveryone] = useState(false);
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (before: string | null = null) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (everyone) params.set("all", "1");
    if (action) params.set("action", action);
    if (before) params.set("before", before);
    try {
      const found = await apiGet<ActivityPage>(`/api/me/activity/?${params}`);
      setPage(found);
      setItems((current) => (before ? [...current, ...found.items] : found.items));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [everyone, action]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Card className="ah-account__card ah-account__card--wide">
      <h2>Actividad</h2>
      <p className="ah-account__muted">Lo que se ha creado, cambiado o borrado, los inicios de sesión y las descargas, con la fecha y la IP.</p>
      <div className="ah-account__actions">
        <select aria-label="Tipo de acción" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">Todas las acciones</option>
          {page?.actions.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
        {page?.is_admin && (
          <label className="ah-account__check">
            <input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} /> De todos los usuarios
          </label>
        )}
        <Button variant="ghost" onClick={() => void load()} disabled={loading}><RefreshCw size={16} /> Actualizar</Button>
      </div>
      {error && <p className="ah-account__error" role="alert">{error}</p>}
      {items.length === 0 && !loading ? (
        <p className="ah-account__muted">Sin actividad registrada.</p>
      ) : (
        <div className="ah-account__table-wrap">
          <table className="ah-account__table">
            <thead>
              <tr>
                <th>Fecha</th>
                {everyone && <th>Usuario</th>}
                <th>Acción</th>
                <th>Sobre qué</th>
                <th>Resultado</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.id}>
                  <td>{when(e.created_at)}</td>
                  {everyone && <td>{e.actor_name || e.actor_sub || "—"}</td>}
                  <td>{e.action_label}</td>
                  <td title={`${e.method} ${e.path}`}>{e.resource || e.path}{e.object_id ? ` #${e.object_id}` : ""}</td>
                  <td>{e.status ?? "—"}</td>
                  <td>{e.ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {loading && <p className="ah-account__muted">Cargando…</p>}
      {page?.next_before && !loading && (
        <Button variant="ghost" onClick={() => void load(page.next_before)}>Cargar más</Button>
      )}
    </Card>
  );
}

function DataCard() {
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<DataSummary>("/api/me/data/").then(setSummary).catch((err: unknown) => setError(apiErrorMessage(err)));
  }, []);

  const download = async () => {
    setBusy(true);
    setError("");
    try {
      await apiDownload("/api/me/export/", "mis-datos.json");
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const counts = Object.entries(summary?.counts ?? {});
  return (
    <Card className="ah-account__card">
      <h2>Mis datos</h2>
      <p className="ah-account__muted">Todo lo tuyo en esta app, en un JSON que puedes guardar o llevarte. Las claves de los dispositivos push no se incluyen.</p>
      <div className="ah-account__actions">
        <Button onClick={() => void download()} disabled={busy}><Download size={16} /> Descargar mis datos</Button>
      </div>
      {error && <p className="ah-account__error" role="alert">{error}</p>}
      {summary && (
        <>
          <h3>Qué hay guardado</h3>
          {counts.length === 0 ? (
            <p className="ah-account__muted">Nada todavía.</p>
          ) : (
            <ul className="ah-account__list">
              {counts.map(([model, n]) => <li key={model}><span>{model}</span><span>{n.toLocaleString("es-ES")}</span></li>)}
            </ul>
          )}
          <h3>Cuánto se guarda</h3>
          <ul className="ah-account__list">
            {Object.entries(summary.retention_days).map(([key, days]) => (
              <li key={key}><span>{RETENTION_LABEL[key] ?? key}</span><span>{days > 0 ? `${days} días` : "Sin límite"}</span></li>
            ))}
            <li><span>Tus datos (lo que creas en la app)</span><span>Hasta que los borres</span></li>
          </ul>
          <p className="ah-account__muted">Para borrar todos tus datos de la app, pídeselo al administrador (python manage.py user_data delete).</p>
        </>
      )}
    </Card>
  );
}

export function AccountPage({ title = "Mi cuenta", subtitle = "Notificaciones, actividad y tus datos en esta app." }: { title?: string; subtitle?: string }) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <div className="ah-account">
        <PushCard />
        <DataCard />
        <ActivityCard />
      </div>
    </>
  );
}

export default AccountPage;
