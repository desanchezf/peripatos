import { useEffect, useState } from "react";
import "./UsageStats.css";

/* Fichero del design system común (design-system/frontend/apps/UsageStats.tsx): lo copia design-system/sync.py.
 *
 * Uso del modelo de lenguaje del usuario: totales, peticiones por día, por modelo y por origen, y las últimas. No
 * depende de los componentes de la app (lo usan también peripatos y zero-toil): recibe cómo cargar los datos.
 * El backend (app `assistant`, o `ia` en zero-toil) devuelve este formato en GET …/usage/?days=N. */

export interface Usage {
  days: number;
  totals: {
    requests: number;
    failed: number;
    prompt_tokens: number;
    completion_tokens: number;
    avg_latency_ms: number | null;
    avg_tokens_per_second: number | null;
  };
  by_day: { day: string; requests: number; failed: number; tokens: number }[];
  by_model: { model: string; requests: number; failed: number; prompt_tokens: number; completion_tokens: number; avg_latency_ms: number | null }[];
  by_source: { source: string; requests: number }[];
  recent: {
    id: number;
    created_at: string;
    source: string;
    model: string;
    status: string;
    error: string;
    latency_ms: number | null;
    prompt_tokens: number | null;
    completion_tokens: number | null;
  }[];
}

const num = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("es-ES"));
const ms = (n: number | null | undefined) =>
  n == null ? "—" : n >= 1000 ? `${(n / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 })} s` : `${n} ms`;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <section className="ah-usage__stat" aria-label={label}>
      <span className="ah-usage__stat-label">{label}</span>
      <span className="ah-usage__stat-value">{value}</span>
    </section>
  );
}

const errorText = (err: unknown) => (err instanceof Error && err.message ? err.message : "No se pudo cargar el uso.");

export function UsageStats({ load }: { load: (days: number) => Promise<Usage> }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Usage | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    load(days)
      .then((r) => {
        if (!alive) return;
        setData(r);
        setError("");
      })
      .catch((err) => alive && setError(errorText(err)));
    return () => {
      alive = false;
    };
  }, [days, load]);

  if (error) return <p className="ah-usage__error" role="alert">{error}</p>;
  if (!data) return <p className="ah-usage__muted">Cargando…</p>;
  const { totals } = data;
  const max = Math.max(1, ...data.by_day.map((d) => d.requests));
  return (
    <div className="ah-usage">
      <div className="ah-usage__range" role="group" aria-label="Periodo">
        {[7, 30, 90].map((d) => (
          <button key={d} type="button" className="ah-usage__chip" aria-pressed={d === days} onClick={() => setDays(d)}>
            {d} días
          </button>
        ))}
      </div>
      <div className="ah-usage__stats">
        <Stat label="Peticiones" value={num(totals.requests)} />
        <Stat label="Tokens (entrada / salida)" value={`${num(totals.prompt_tokens)} / ${num(totals.completion_tokens)}`} />
        <Stat label="Latencia media" value={ms(totals.avg_latency_ms)} />
        <Stat label="Velocidad media" value={totals.avg_tokens_per_second == null ? "—" : `${num(totals.avg_tokens_per_second)} tok/s`} />
        <Stat label="Fallidas" value={num(totals.failed)} />
      </div>
      {totals.requests === 0 ? (
        <p className="ah-usage__muted">Sin peticiones al modelo en estos {data.days} días.</p>
      ) : (
        <>
          <section className="ah-usage__panel" aria-label="Peticiones por día">
            <h3>Peticiones por día</h3>
            <ul className="ah-usage__bars">
              {data.by_day.map((d) => (
                <li key={d.day} title={`${d.day}: ${d.requests} peticiones${d.failed ? `, ${d.failed} fallidas` : ""}, ${d.tokens} tokens de salida`}>
                  <span className="ah-usage__bar" style={{ blockSize: `${(d.requests / max) * 100}%` }} />
                  <span className="ah-usage__bar-label">
                    {d.day.slice(8)}/{d.day.slice(5, 7)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="ah-usage__panel" aria-label="Por modelo">
            <h3>Por modelo</h3>
            <table className="ah-usage__table">
              <thead>
                <tr>
                  <th>Modelo</th>
                  <th>Peticiones</th>
                  <th>Fallidas</th>
                  <th>Tokens entrada</th>
                  <th>Tokens salida</th>
                  <th>Latencia media</th>
                </tr>
              </thead>
              <tbody>
                {data.by_model.map((m) => (
                  <tr key={m.model}>
                    <td>{m.model}</td>
                    <td>{num(m.requests)}</td>
                    <td>{num(m.failed)}</td>
                    <td>{num(m.prompt_tokens)}</td>
                    <td>{num(m.completion_tokens)}</td>
                    <td>{ms(m.avg_latency_ms)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="ah-usage__muted">Origen: {data.by_source.map((s) => `${s.source} (${num(s.requests)})`).join(" · ")}</p>
          </section>
          <section className="ah-usage__panel" aria-label="Últimas peticiones">
            <h3>Últimas peticiones</h3>
            <table className="ah-usage__table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Origen</th>
                  <th>Modelo</th>
                  <th>Estado</th>
                  <th>Latencia</th>
                  <th>Tokens</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((r) => (
                  <tr key={r.id}>
                    <td>{new Date(r.created_at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td>{r.source || "app"}</td>
                    <td>{r.model}</td>
                    <td className={r.status === "failed" ? "ah-usage__failed" : ""} title={r.error || undefined}>
                      {r.status === "failed" ? "Fallida" : "Completada"}
                    </td>
                    <td>{ms(r.latency_ms)}</td>
                    <td>
                      {num(r.prompt_tokens)} / {num(r.completion_tokens)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
