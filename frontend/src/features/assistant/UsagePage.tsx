import { api } from '../../api/client'
import { UsageStats, type Usage } from '../../apps/UsageStats'

const load = (days: number) => api<Usage>(`/api/assistant/usage/?days=${days}`)

/** Uso del asistente del usuario: peticiones, tokens y latencia (registro de cada mensaje en el backend). */
export default function UsagePage() {
  return (
    <div className="nt-page">
      <header className="nt-page-head">
        <div>
          <h1 className="t-title-1">Uso del asistente</h1>
          <p className="nt-muted">Tus peticiones al modelo. La conversación completa (cifrada) solo se ve en el admin.</p>
        </div>
      </header>
      <UsageStats load={load} />
    </div>
  )
}
