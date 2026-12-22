import { Link } from "react-router-dom";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";

import { useApiList } from "../api/useApiResource";
import { Card, PageHeader } from "../components";
import "./AlertsPage.css";

/* Fichero del design system común (design-system/frontend/apps/AlertsPage.tsx): lo copia design-system/sync.py.
 *
 * Sección «Avisos» de las apps que los calculan al vuelo (GET <endpoint>: lista de avisos, sin guardar ni marcar como
 * leídos). Fin y betting tienen su propio canal de notificaciones con «leído». */

export interface Alert {
  level: "neg" | "warn" | "info";
  title: string;
  detail?: string;
  /** Ruta del frontal donde resolverlo. */
  to?: string;
}

const ICON = { neg: CircleAlert, warn: TriangleAlert, info: Info };

export function AlertsPage({ endpoint, title = "Avisos", subtitle }: { endpoint: string; title?: string; subtitle?: string }) {
  const alerts = useApiList<Alert>(endpoint);
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {alerts.error && <p className="ah-alerts__error" role="alert">{alerts.error}</p>}
      <Card>
        {alerts.loading && alerts.data.length === 0 && <p className="ah-alerts__empty">Cargando…</p>}
        {!alerts.loading && !alerts.error && alerts.data.length === 0 && <p className="ah-alerts__empty">Todo en orden: no hay avisos.</p>}
        <ul className="ah-alerts">
          {alerts.data.map((a, i) => {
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
              <li key={i} className={`ah-alerts__item ah-alerts__item--${a.level}`}>
                {a.to ? <Link to={a.to} className="ah-alerts__link">{body}</Link> : <div className="ah-alerts__link">{body}</div>}
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
