import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { Lab } from '../types'
import { Badge, Card, EmptyState, Loading } from '../ui'
import { StaffLink } from '../manage/kit'

export function LabStatus({ lab }: { lab: Lab }) {
  return lab.done ? <Badge tone="success" icon="check">Hecho</Badge> : <Badge>Pendiente</Badge>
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
          <p className="nt-muted">Descarga el enunciado, hazlo en tu ordenador y márcalo como hecho.</p>
        </div>
        <div className="nt-toolbar">
          {data.length > 0 && <StaffLink to="/peripatos/labs/generate" icon="spark" variant="secondary">Generar con IA</StaffLink>}
          {data.length > 0 && <StaffLink to="/peripatos/labs/new">Nuevo laboratorio</StaffLink>}
        </div>
      </header>
      {data.length === 0
        ? <EmptyState icon="flask" title="Aún no hay laboratorios" create={{ to: '/peripatos/labs/new', label: 'Nuevo laboratorio' }} generate="/peripatos/labs/generate" />
        : (
          <Card padding={false}>
            <ul className="pt-list">
              {data.map((lab) => (
                <li key={lab.id}>
                  <Link className="pt-row pt-row-link" to={`/peripatos/labs/${lab.id}`}>
                    <span className="nt-grow nt-ellipsis">{lab.title}</span>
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
