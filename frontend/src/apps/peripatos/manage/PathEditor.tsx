import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Card, Loading, TextField } from '../ui'
import { Checkbox, EditorPage, RowTools, SelectField } from './kit'
import { moved, useCatalog, useEditor } from './hooks'

type Kind = 'core' | 'recommended' | 'alternative' | 'optional'
interface NodeForm {
  id?: number
  title: string
  description: string
  kind: Kind
  material: number | null
  quiz: number | null
  lab: number | null
  training: number | null
  resource_url: string
}
interface StageForm { id?: number; title: string; description: string; nodes: NodeForm[] }
interface PathForm { id?: number; title: string; summary: string; description: string; published: boolean; order: number; stages: StageForm[] }

const KIND_LABEL: Record<Kind, string> = { core: 'Imprescindible', recommended: 'Recomendado', alternative: 'Alternativa', optional: 'Opcional' }
const newNode = (): NodeForm => ({ title: '', description: '', kind: 'core', material: null, quiz: null, lab: null, training: null, resource_url: '' })
const newStage = (): StageForm => ({ title: '', description: '', nodes: [newNode()] })
const EMPTY: PathForm = { title: '', summary: '', description: '', published: true, order: 0, stages: [newStage()] }

const toId = (value: string) => (value ? Number(value) : null)

export default function PathEditor() {
  const { id } = useParams()
  const catalog = useCatalog()
  const editor = useEditor<PathForm>({
    endpoint: '/api/roadmap/manage/paths/', id, empty: EMPTY, invalidate: ['paths', 'path'],
    done: (saved) => (saved ? `/peripatos/paths/${saved.id}` : '/peripatos/paths'),
  })
  const [draft, setForm] = useState<PathForm | null>(null)
  const form = draft ?? editor.initial ?? null

  if (editor.loadError) throw editor.loadError
  if (!form || !catalog) return <Loading />
  const set = (patch: Partial<PathForm>) => setForm({ ...form, ...patch })
  const setStages = (stages: StageForm[]) => set({ stages })
  const setStage = (si: number, patch: Partial<StageForm>) => setStages(form.stages.map((s, i) => (i === si ? { ...s, ...patch } : s)))
  const setNode = (si: number, ni: number, patch: Partial<NodeForm>) =>
    setStage(si, { nodes: form.stages[si].nodes.map((n, i) => (i === ni ? { ...n, ...patch } : n)) })

  return (
    <EditorPage
      back={{ to: id ? `/peripatos/paths/${id}` : '/peripatos/paths', label: 'Trayectorias' }}
      title={id ? 'Editar trayectoria' : 'Nueva trayectoria'}
      subtitle="Etapas en orden; en cada una, los temas que la componen."
      onSubmit={() => editor.save.mutate(form)}
      saving={editor.save.isPending}
      error={editor.save.error ?? editor.remove.error}
      onDelete={id ? () => editor.remove.mutate() : undefined}
      deleteLabel="¿Borrar esta trayectoria y el avance de quienes la siguen?"
    >
      <Card>
        <div className="nt-form">
          <div className="nt-form-row">
            <TextField label="Título" required value={form.title} onChange={(e) => set({ title: e.target.value })} />
            <TextField label="Orden" type="number" min={0} value={form.order} onChange={(e) => set({ order: Number(e.target.value) || 0 })} />
          </div>
          <TextField label="Resumen" maxLength={300} value={form.summary} onChange={(e) => set({ summary: e.target.value })} />
          <TextField label="Descripción (Markdown)" multiline rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} />
          <Checkbox label="Publicada (si no, solo la ve staff)" checked={form.published} onChange={(published) => set({ published })} />
        </div>
      </Card>

      <ol className="pt-edit-list">
        {form.stages.map((stage, si) => (
          <li key={stage.id ?? `new-${si}`} className="pt-edit-item">
            <div className="pt-edit-item-head">
              <strong>Etapa {si + 1}</strong>
              <RowTools index={si} count={form.stages.length} label={`la etapa ${si + 1}`}
                move={(from, to) => setStages(moved(form.stages, from, to))}
                remove={(i) => setStages(form.stages.filter((_, j) => j !== i))} />
            </div>
            <div className="nt-form-row">
              <TextField label="Título de la etapa" required value={stage.title} onChange={(e) => setStage(si, { title: e.target.value })} />
              <TextField label="Descripción" value={stage.description} onChange={(e) => setStage(si, { description: e.target.value })} />
            </div>
            <ol className="pt-edit-list">
              {stage.nodes.map((node, ni) => (
                <li key={node.id ?? `new-${ni}`} className="pt-edit-item">
                  <div className="pt-edit-item-head">
                    <strong>Tema {ni + 1}</strong>
                    <RowTools index={ni} count={stage.nodes.length} label={`el tema ${ni + 1}`}
                      move={(from, to) => setStage(si, { nodes: moved(stage.nodes, from, to) })}
                      remove={(i) => setStage(si, { nodes: stage.nodes.filter((_, j) => j !== i) })} />
                  </div>
                  <div className="nt-form-row">
                    <TextField label="Tema" required value={node.title} onChange={(e) => setNode(si, ni, { title: e.target.value })} />
                    <SelectField label="Tipo" value={node.kind} onChange={(kind) => setNode(si, ni, { kind: kind as Kind })}>
                      {Object.entries(KIND_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </SelectField>
                  </div>
                  <TextField label="Descripción (Markdown)" multiline rows={2} value={node.description} onChange={(e) => setNode(si, ni, { description: e.target.value })} />
                  <div className="nt-form-row">
                    <SelectField label="Lectura" value={node.material ?? ''} onChange={(v) => setNode(si, ni, { material: toId(v) })}>
                      <option value="">—</option>
                      {catalog.materials.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                    </SelectField>
                    <SelectField label="Cuestionario" value={node.quiz ?? ''} onChange={(v) => setNode(si, ni, { quiz: toId(v) })}>
                      <option value="">—</option>
                      {catalog.quizzes.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
                    </SelectField>
                    <SelectField label="Laboratorio" value={node.lab ?? ''} onChange={(v) => setNode(si, ni, { lab: toId(v) })}>
                      <option value="">—</option>
                      {catalog.labs.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                    </SelectField>
                    <SelectField label="Formación" value={node.training ?? ''} onChange={(v) => setNode(si, ni, { training: toId(v) })}>
                      <option value="">—</option>
                      {catalog.trainings.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                    </SelectField>
                  </div>
                  <TextField label="Recurso externo (opcional)" type="url" placeholder="https://" value={node.resource_url} onChange={(e) => setNode(si, ni, { resource_url: e.target.value })} />
                </li>
              ))}
            </ol>
            <Button size="sm" variant="ghost" icon="plus" className="pt-edit-add" onClick={() => setStage(si, { nodes: [...stage.nodes, newNode()] })}>Añadir tema</Button>
          </li>
        ))}
      </ol>
      <Button icon="plus" className="pt-edit-add" onClick={() => setStages([...form.stages, newStage()])}>Añadir etapa</Button>
    </EditorPage>
  )
}
