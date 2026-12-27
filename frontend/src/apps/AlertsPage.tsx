import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CircleAlert, Info, RefreshCw, Sparkles, TriangleAlert, X } from "lucide-react";

import { apiErrorMessage, apiPatch, apiPost } from "../api/client";
import { useApiOne } from "../api/useApiResource";
import { Button, Card, PageHeader } from "../components";
import "./AlertsPage.css";

/* Fichero del design system común (design-system/frontend/apps/AlertsPage.tsx): lo copia design-system/sync.py.
 *
 * Sección «Avisos»: los genera el LLM leyendo los datos del usuario (backend: common/notices.py, API /api/notices/),
 * cada cierto tiempo según la cadencia que elige el usuario aquí, o al momento con «Generar ahora». */

export type AlertLevel = "neg" | "warn" | "info";

export interface Notice {
  id: number;
  level: AlertLevel;
  title: string;
  detail: string;
  /** Ruta del frontal donde resolverlo. */
  link: string;
  created_at: string;
}

type Unit = "minutes" | "hours" | "days" | "weeks";

interface NoticesState {
  notices: Notice[];
  configured: boolean;
  settings: {
    enabled: boolean;
    cadence_value: number;
    cadence_unit: Unit;
    last_run_at: string | null;
    next_run_at: string | null;
    running: boolean;
    last_error: string;
  };
}

const ICON = { neg: CircleAlert, warn: TriangleAlert, info: Info };
const UNITS: [Unit, string, string][] = [
  ["minutes", "minuto", "minutos"],
  ["hours", "hora", "horas"],
  ["days", "día", "días"],
  ["weeks", "semana", "semanas"],
];

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }) : "—";

/** Avisos generados, con su cadencia. Sirve de página entera (AlertsPage) o de bloque dentro de otra. */
export function GeneratedNotices() {
  const [running, setRunning] = useState(false);
  const state = useApiOne<NoticesState>("/api/notices/", { refresh: running ? 3000 : undefined });
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ value: string; unit: Unit; enabled: boolean } | null>(null);
  // Solo una respuesta completa (en los tests, otra API simulada puede contestar cualquier cosa)
  const data = state.data?.settings ? state.data : null;
  const busy = running || Boolean(data?.settings.running);
  // «Generar ahora» espera a que el worker termine (running vuelve a false) y deja de consultar tan a menudo
  const finished = running && data !== null && !data.settings.running;
  useEffect(() => {
    if (finished) setRunning(false);
  }, [finished]);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      state.reload();
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  };
  const generate = () => act(async () => { await apiPost("/api/notices/run/"); setRunning(true); });
  const dismiss = (id: number) => act(() => apiPost(`/api/notices/${id}/dismiss/`));

  const settings = data?.settings;
  const form = draft ?? (settings ? { value: String(settings.cadence_value), unit: settings.cadence_unit, enabled: settings.enabled } : null);
  const saveCadence = (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    void act(async () => {
      await apiPatch("/api/notices/settings/", { cadence_value: Number(form.value), cadence_unit: form.unit, enabled: form.enabled });
      setDraft(null);
    });
  };

  return (
    <>
      {(error || state.error) && <p className="ah-alerts__error" role="alert">{error ?? state.error}</p>}
      <Card>
        <div className="ah-alerts__bar">
          <p className="ah-alerts__meta">
            {busy ? "Generando avisos con la IA…" : `Generados con IA · última vez ${when(settings?.last_run_at ?? null)}`}
          </p>
          <Button variant="soft" icon={busy ? <RefreshCw size={16} className="ah-alerts__spin" /> : <Sparkles size={16} />} onClick={generate} disabled={busy || !data?.configured}>
            {busy ? "Generando…" : "Generar ahora"}
          </Button>
        </div>
        {settings?.last_error && !busy && <p className="ah-alerts__error">No se pudieron generar: {settings.last_error}</p>}
        {state.loading && !data && <p className="ah-alerts__empty">Cargando…</p>}
        {data && data.notices.length === 0 && (
          <p className="ah-alerts__empty">{settings?.last_run_at ? "Todo en orden: no hay avisos." : "Aún no se han generado avisos."}</p>
        )}
        <ul className="ah-alerts">
          {data?.notices.map((a) => {
            const Icon = ICON[a.level] ?? Info;
            const body = (
              <>
                <Icon size={18} aria-hidden className="ah-alerts__icon" />
                <span className="ah-alerts__text">
                  <span className="ah-alerts__title">{a.title}</span>
                  {a.detail && <span className="ah-alerts__detail">{a.detail}</span>}
                </span>
              </>
            );
            return (
              <li key={a.id} className={`ah-alerts__item ah-alerts__item--${a.level}`}>
                {a.link ? <Link to={a.link} className="ah-alerts__link">{body}</Link> : <div className="ah-alerts__link">{body}</div>}
                <button type="button" className="ah-alerts__dismiss" aria-label={`Descartar «${a.title}»`} title="Descartar" onClick={() => void dismiss(a.id)}>
                  <X size={16} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      {form && (
        <Card>
          <form className="ah-alerts__cadence" onSubmit={saveCadence}>
            <label className="ah-alerts__check">
              <input type="checkbox" checked={form.enabled} onChange={(e) => setDraft({ ...form, enabled: e.target.checked })} />
              Generar avisos automáticamente cada
            </label>
            <input
              className="ah-alerts__input" type="number" min={1} max={1000} required aria-label="Cadencia"
              value={form.value} disabled={!form.enabled} onChange={(e) => setDraft({ ...form, value: e.target.value })}
            />
            <select
              className="ah-alerts__input" aria-label="Unidad" value={form.unit} disabled={!form.enabled}
              onChange={(e) => setDraft({ ...form, unit: e.target.value as Unit })}
            >
              {UNITS.map(([unit, one, many]) => <option key={unit} value={unit}>{form.value === "1" ? one : many}</option>)}
            </select>
            <Button type="submit" variant="ghost" disabled={!draft}>Guardar</Button>
            {settings?.enabled && <span className="ah-alerts__meta">Próxima: {when(settings.next_run_at)}</span>}
          </form>
        </Card>
      )}
    </>
  );
}

export function AlertsPage({ title = "Avisos", subtitle = "Lo que conviene atender, según tus datos." }: { title?: string; subtitle?: string }) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <GeneratedNotices />
    </>
  );
}
