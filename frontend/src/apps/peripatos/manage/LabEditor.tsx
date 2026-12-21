import { apiDownload } from '../../../api/client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../api'
import { Badge, Button, Card, Icon, Loading, TextField } from '../ui'
import { formatDay } from '../lib/format'
import { EditorPage } from './kit'
import { useEditor } from './hooks'

interface LabForm { id?: number; title: string; statement: string; theory: string; due_date: string | null }
interface Review {
  id: number
  username: string
  file_name: string
  file_url: string
  comment: string
  status: 'submitted' | 'reviewed'
  status_label: string
  feedback: string
  submitted_at: string
}

const EMPTY: LabForm = { title: '', statement: '', theory: '', due_date: null }

function ReviewItem({ review, lab }: { review: Review; lab: string }) {
  const queryClient = useQueryClient()
  const [feedback, setFeedback] = useState(review.feedback)
  const save = useMutation({
    mutationFn: (status: Review['status']) => api(`/api/labs/manage/submissions/${review.id}/`, { method: 'PATCH', json: { status, feedback } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reviews', lab] })
      queryClient.invalidateQueries({ queryKey: ['lab'] })
    },
  })
  return (
    <li className="pt-submission">
      <div className="pt-row">
        <strong>{review.username}</strong>
        <a className="nt-grow nt-ellipsis" href={review.file_url} title={review.file_name} onClick={(event) => { event.preventDefault(); void apiDownload(review.file_url, review.file_name) }}><Icon name="download" size={14} /> {review.file_name}</a>
        <Badge tone={review.status === 'reviewed' ? 'success' : 'secondary'}>{review.status_label}</Badge>
      </div>
      <p className="pt-row-meta nt-muted">{formatDay(review.submitted_at)}{review.comment ? ` · ${review.comment}` : ''}</p>
      <TextField label="Revisión" multiline rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
      <div className="nt-form-actions">
        {review.status === 'reviewed' && <Button size="sm" variant="ghost" disabled={save.isPending} onClick={() => save.mutate('submitted')}>Reabrir</Button>}
        <Button size="sm" variant="primary" icon="check" disabled={save.isPending} onClick={() => save.mutate('reviewed')}>
          {review.status === 'reviewed' ? 'Guardar revisión' : 'Marcar revisada'}
        </Button>
      </div>
    </li>
  )
}

export default function LabEditor() {
  const { id } = useParams()
  const editor = useEditor<LabForm>({
    endpoint: '/api/labs/manage/labs/', id, empty: EMPTY, invalidate: ['labs', 'lab', 'dashboard'],
    done: (saved) => (saved ? `/peripatos/labs/${saved.id}` : '/peripatos/labs'),
  })
  const reviews = useQuery({ queryKey: ['reviews', id], queryFn: () => api<Review[]>(`/api/labs/manage/submissions/?lab=${id}`), enabled: id !== undefined })
  const [draft, setForm] = useState<LabForm | null>(null)
  const form = draft ?? editor.initial ?? null

  if (editor.loadError) throw editor.loadError
  if (!form) return <Loading />
  const set = (patch: Partial<LabForm>) => setForm({ ...form, ...patch })

  return (
    <EditorPage
      wide
      back={{ to: id ? `/peripatos/labs/${id}` : '/peripatos/labs', label: 'Laboratorios' }}
      title={id ? 'Editar laboratorio' : 'Nuevo laboratorio'}
      onSubmit={() => editor.save.mutate(form)}
      saving={editor.save.isPending}
      error={editor.save.error ?? editor.remove.error}
      onDelete={id ? () => editor.remove.mutate() : undefined}
      deleteLabel="¿Borrar este laboratorio y todas sus entregas?"
    >
      <div className="pt-lab">
        <section className="pt-lab-main">
          <Card>
            <div className="nt-form">
              <div className="nt-form-row">
                <TextField label="Título" required value={form.title} onChange={(e) => set({ title: e.target.value })} />
                <TextField label="Fecha límite (opcional)" type="date" value={form.due_date ?? ''} onChange={(e) => set({ due_date: e.target.value || null })} />
              </div>
              <TextField label="Enunciado (Markdown)" multiline rows={10} value={form.statement} onChange={(e) => set({ statement: e.target.value })} />
              <TextField label="Teoría (Markdown, opcional)" multiline rows={8} value={form.theory} onChange={(e) => set({ theory: e.target.value })} />
            </div>
          </Card>
        </section>
        {id !== undefined && (
          <aside className="pt-lab-side">
            <Card title="Entregas" icon="upload" padding={false} actions={<span className="nt-nav-count">{reviews.data?.length ?? 0}</span>}>
              {reviews.isPending ? <Loading /> : reviews.data?.length === 0
                ? <p className="pt-card-note nt-muted">Aún no hay entregas.</p>
                : <ul className="pt-list">{reviews.data?.map((review) => <ReviewItem key={review.id} review={review} lab={id} />)}</ul>}
            </Card>
          </aside>
        )}
      </div>
    </EditorPage>
  )
}
