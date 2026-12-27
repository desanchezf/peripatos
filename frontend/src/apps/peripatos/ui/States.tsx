import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useIsStaff } from '../staff'
import { Icon, type IconName } from './Icon'

export function Loading() {
  return <p className="pt-loading nt-muted" role="status">Cargando…</p>
}

/** Sin contenido todavía. A staff le ofrece el formulario para crearlo */
export function EmptyState({ icon, title, create, generate, children }: { icon: IconName; title: string; create?: { to: string; label: string }; generate?: string; children?: ReactNode }) {
  const staff = useIsStaff()
  return (
    <div className="nt-empty">
      <Icon name={icon} size={32} />
      <h2 className="t-title-3">{title}</h2>
      {children && <p className="nt-muted">{children}</p>}
      {staff && (create || generate) && (
        <div className="nt-toolbar">
          {generate && <Link className="nt-btn nt-btn-sm" to={generate}><Icon name="spark" size={14} />Generar con IA</Link>}
          {create && <Link className="nt-btn nt-btn-primary nt-btn-sm" to={create.to}><Icon name="plus" size={14} />{create.label}</Link>}
        </div>
      )}
    </div>
  )
}
