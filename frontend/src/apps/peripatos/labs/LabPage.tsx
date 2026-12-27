import { apiDownload } from '../../../api/client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import type { Lab } from '../types'
import { Button, Card, Icon, Loading, Markdown } from '../ui'
import { errorText } from '../lib/format'
import { StaffDelete, StaffLink } from '../manage/kit'
import { LabStatus } from './LabsPage'

export default function LabPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { data: lab, isPending, error } = useQuery({ queryKey: ['lab', id], queryFn: () => api<Lab>(`/api/labs/labs/${id}/`) })
  const [tab, setTab] = useState<'statement' | 'theory'>('statement')

  const download = useMutation({ mutationFn: () => apiDownload(`/api/labs/labs/${id}/statement/`, `laboratorio-${id}.md`) })
  const done = useMutation({
    mutationFn: (value: boolean) => api(`/api/labs/labs/${id}/done/`, { method: value ? 'POST' : 'DELETE' }),
    onSuccess: () => {
      for (const key of ['lab', 'labs', 'trainings', 'dashboard']) queryClient.invalidateQueries({ queryKey: [key] })
    },
  })

  if (error) throw error
  if (isPending) return <Loading />
  const failure = download.error ?? done.error

  return (
    <div className="nt-page nt-page-wide">
      <header className="nt-page-head">
        <div>
          <Link to="/peripatos/labs" className="pt-back"><Icon name="chevron-left" size={14} />Laboratorios</Link>
          <h1 className="t-title-1">{lab.title}</h1>
        </div>
        <div className="pt-head-actions">
          <StaffLink to={`/peripatos/labs/${lab.id}/edit`} icon="edit" variant="secondary">Editar</StaffLink>
          <StaffDelete endpoint={`/api/labs/manage/labs/${lab.id}/`} confirm="¿Borrar este laboratorio?" invalidate={['labs', 'lab', 'dashboard']} to="/peripatos/labs" />
          <LabStatus lab={lab} />
        </div>
      </header>

      <div className="pt-lab">
        <section className="pt-lab-main">
          <div className="nt-segmented" role="group" aria-label="Contenido del laboratorio">
            <button type="button" aria-pressed={tab === 'statement'} onClick={() => setTab('statement')}>Enunciado</button>
            <button type="button" aria-pressed={tab === 'theory'} onClick={() => setTab('theory')}>Teoría</button>
          </div>
          <Card>
            {(tab === 'statement' ? lab.statement : lab.theory)
              ? <Markdown>{tab === 'statement' ? lab.statement : lab.theory}</Markdown>
              : <p className="nt-muted">{tab === 'statement' ? 'Este laboratorio aún no tiene enunciado.' : 'Este laboratorio no incluye teoría.'}</p>}
          </Card>
        </section>

        <aside className="pt-lab-side">
          <Card title="Hazlo en tu ordenador" icon="download">
            <div className="nt-form">
              <p className="nt-muted">Descarga el enunciado con la teoría y resuélvelo por tu cuenta. No hace falta entregar la solución: cada ejercicio explica cómo comprobar que lo has hecho bien.</p>
              <Button variant="primary" icon="download" disabled={download.isPending} onClick={() => download.mutate()}>
                {download.isPending ? 'Descargando…' : 'Descargar enunciado (.md)'}
              </Button>
              {lab.done
                ? <Button icon="x" disabled={done.isPending} onClick={() => done.mutate(false)}>Marcar como pendiente</Button>
                : <Button icon="check" disabled={done.isPending} onClick={() => done.mutate(true)}>Marcar como hecho</Button>}
              {failure && <p className="pt-error" role="alert">{errorText(failure) || 'No se pudo completar la acción'}</p>}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  )
}
