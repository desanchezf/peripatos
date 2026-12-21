import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { Lab } from '../types'
import { Badge, Card, EmptyState, Loading } from '../ui'
import { formatDay } from '../lib/format'
import { StaffLink } from '../manage/kit'

export function LabStatus({ lab }: { lab: Lab }) {
  const latest = lab.submissions[0]
  if (!latest) return <Badge>Sin entregar</Badge>
  return latest.status === 'reviewed'
    ? <Badge tone="success" icon="check">{latest.status_label}</Badge>
    : <Badge tone="secondary" icon="upload">{latest.status_label}</Badge>
}

export default function LabsPage() {
  const { data, isPending, error } = useQuery({ queryKey: ['labs'], queryFn: () => api<Lab[]>('/api/labs/labs/') })
  if (error) throw error
  if (isPending) return <Loading />
  return (
    <div className="nt-page nt-page-wide">
      <header className="nt-page-head">
        <div>
          <h1 className="t-title-1">Laboratorios</h1>
          <p className="nt-muted">Lee el enunciado y la teoría, y sube tu solución.</p>
        </div>
        {data.length > 0 && <StaffLink to="/peripatos/labs/new">Nuevo laboratorio</StaffLink>}
      </header>
      {data.length === 0
        ? <EmptyState icon="flask" title="Aún no hay laboratorios" create={{ to: '/peripatos/labs/new', label: 'Nuevo laboratorio' }} />
        : (
          <Card padding={false}>
            <ul className="pt-list">
              {data.map((lab) => (
                <li key={lab.id}>
                  <Link className="pt-row pt-row-link" to={`/peripatos/labs/${lab.id}`}>
                    <span className="nt-grow nt-ellipsis">{lab.title}</span>
                    {lab.due_date && <span className="pt-row-meta nt-muted">Hasta el {formatDay(lab.due_date)}</span>}
                    <LabStatus lab={lab} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
    </div>
  )
}
