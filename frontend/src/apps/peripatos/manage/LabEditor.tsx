import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Card, Loading, TextField } from '../ui'
import { EditorPage } from './kit'
import { useEditor } from './hooks'

interface LabForm { id?: number; title: string; statement: string; theory: string }

const EMPTY: LabForm = { title: '', statement: '', theory: '' }

export default function LabEditor() {
  const { id } = useParams()
  const editor = useEditor<LabForm>({
    endpoint: '/api/labs/manage/labs/', id, empty: EMPTY, invalidate: ['labs', 'lab', 'dashboard'],
    done: (saved) => (saved ? `/peripatos/labs/${saved.id}` : '/peripatos/labs'),
  })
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
      subtitle="El usuario descarga el enunciado y lo hace en su ordenador; no entrega la solución."
      onSubmit={() => editor.save.mutate(form)}
      saving={editor.save.isPending}
      error={editor.save.error ?? editor.remove.error}
      onDelete={id ? () => editor.remove.mutate() : undefined}
      deleteLabel="¿Borrar este laboratorio?"
    >
      <Card>
        <div className="nt-form">
          <TextField label="Título" required value={form.title} onChange={(e) => set({ title: e.target.value })} />
          <TextField label="Enunciado (Markdown)" multiline rows={14} value={form.statement} onChange={(e) => set({ statement: e.target.value })} />
          <TextField label="Teoría (Markdown, opcional)" multiline rows={10} value={form.theory} onChange={(e) => set({ theory: e.target.value })} />
        </div>
      </Card>
    </EditorPage>
  )
}
