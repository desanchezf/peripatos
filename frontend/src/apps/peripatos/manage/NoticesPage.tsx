import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { api } from '../api'
import { Badge, Button, Card, Icon, IconButton, Loading, TextField } from '../ui'
import { errorText, formatDay } from '../lib/format'
import { Checkbox, SelectField } from './kit'
import { useIsStaff } from './hooks'

interface NoticeRow { id: number; title: string; body: string; level: 'info' | 'warning'; level_label: string; active: boolean; created_at: string }

const ENDPOINT = '/api/dashboard/manage/notices/'

export default function NoticesPage() {
  const staff = useIsStaff()
  const queryClient = useQueryClient()
  const notices = useQuery({ queryKey: ['manage-notices'], queryFn: () => api<NoticeRow[]>(ENDPOINT), enabled: staff })
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [level, setLevel] = useState<NoticeRow['level']>('info')

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['manage-notices'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }
  const add = useMutation({
    mutationFn: () => api(ENDPOINT, { method: 'POST', json: { title, body, level } }),
    onSuccess: () => { setTitle(''); setBody(''); setLevel('info'); refresh() },
  })
  const update = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) => api(`${ENDPOINT}${id}/`, { method: 'PATCH', json: { active } }),
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: (id: number) => api(`${ENDPOINT}${id}/`, { method: 'DELETE' }), onSuccess: refresh })

  if (!staff) return <Navigate to="/peripatos" replace />
  if (notices.error) throw notices.error
  if (notices.isPending) return <Loading />

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (title.trim()) add.mutate()
  }
  const error = add.error ?? update.error ?? remove.error

  return (
    <div className="nt-page">
      <header className="nt-page-head">
        <div>
          <Link to="/peripatos" className="pt-back"><Icon name="chevron-left" size={14} />Dashboard</Link>
          <h1 className="t-title-1">Avisos</h1>
          <p className="nt-muted">Se muestran en el panel de todos los usuarios hasta que los descartan.</p>
        </div>
      </header>

      <Card title="Nuevo aviso" icon="plus">
        <form className="nt-form" onSubmit={submit}>
          <div className="nt-form-row">
            <TextField label="Título" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <SelectField label="Nivel" value={level} onChange={(value) => setLevel(value as NoticeRow['level'])}>
              <option value="info">Información</option>
              <option value="warning">Importante</option>
            </SelectField>
          </div>
          <TextField label="Texto (opcional)" multiline rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
          {error && <p className="pt-error" role="alert">{errorText(error) || 'No se pudo guardar'}</p>}
          <div className="nt-form-actions">
            <Button variant="primary" type="submit" icon="plus" disabled={!title.trim() || add.isPending}>Publicar</Button>
          </div>
        </form>
      </Card>

      <Card title="Publicados" icon="alert" padding={false} actions={<span className="nt-nav-count">{notices.data.length}</span>}>
        {notices.data.length === 0 && <p className="pt-card-note nt-muted">Todavía no hay avisos.</p>}
        <ul className="pt-list">
          {notices.data.map((notice) => (
            <li key={notice.id} className="pt-row">
              <span className="nt-grow nt-ellipsis">
                <strong>{notice.title}</strong> <span className="nt-muted t-caption">{formatDay(notice.created_at)}{notice.body ? ` · ${notice.body}` : ''}</span>
              </span>
              <Badge tone={notice.level === 'warning' ? 'warning' : 'secondary'}>{notice.level_label}</Badge>
              <Checkbox label="Activo" checked={notice.active} onChange={(active) => update.mutate({ id: notice.id, active })} />
              <IconButton icon="trash" label={`Borrar «${notice.title}»`} onClick={() => { if (window.confirm('¿Borrar este aviso?')) remove.mutate(notice.id) }} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
