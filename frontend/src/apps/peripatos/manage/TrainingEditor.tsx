import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Card, Loading, TextField } from '../ui'
import { EditorPage, RowTools, SelectField } from './kit'
import { moved, useCatalog, useEditor, type Catalog } from './hooks'

interface StepForm { id?: number; material: number | null; quiz: number | null; lab: number | null }
interface TrainingForm { id?: number; title: string; description: string; target_date: string | null; order: number; steps: StepForm[] }

const EMPTY: TrainingForm = { title: '', description: '', target_date: null, order: 0, steps: [] }
const KINDS = ['material', 'quiz', 'lab'] as const

const stepValue = (step: StepForm) => KINDS.map((kind) => (step[kind] ? `${kind}:${step[kind]}` : '')).find(Boolean) ?? ''

function parseStep(value: string, id?: number): StepForm {
  const [kind, item] = value.split(':')
  return { id, material: null, quiz: null, lab: null, [kind]: Number(item) }
}

export function ItemOptions({ catalog, kinds = KINDS }: { catalog: Catalog; kinds?: readonly ('material' | 'quiz' | 'lab')[] }) {
  return (
    <>
      {kinds.includes('material') && <optgroup label="Lecturas">{catalog.materials.map((m) => <option key={m.id} value={`material:${m.id}`}>{m.title}</option>)}</optgroup>}
      {kinds.includes('quiz') && <optgroup label="Cuestionarios">{catalog.quizzes.map((q) => <option key={q.id} value={`quiz:${q.id}`}>{q.title}</option>)}</optgroup>}
      {kinds.includes('lab') && <optgroup label="Laboratorios">{catalog.labs.map((l) => <option key={l.id} value={`lab:${l.id}`}>{l.title}</option>)}</optgroup>}
    </>
  )
}

export default function TrainingEditor() {
  const { id } = useParams()
  const catalog = useCatalog()
  const editor = useEditor<TrainingForm>({
    endpoint: '/api/roadmap/manage/trainings/', id, empty: EMPTY, invalidate: ['trainings', 'dashboard', 'paths'],
    done: (saved) => (saved ? `/peripatos/roadmap/${saved.id}` : '/peripatos/roadmap'),
  })
  const [draft, setForm] = useState<TrainingForm | null>(null)
  const [adding, setAdding] = useState('')
  const form = draft ?? editor.initial ?? null

  if (editor.loadError) throw editor.loadError
  if (!form || !catalog) return <Loading />
  const set = (patch: Partial<TrainingForm>) => setForm({ ...form, ...patch })
  const empty = !catalog.materials.length && !catalog.quizzes.length && !catalog.labs.length

  return (
    <EditorPage
      back={{ to: id ? `/peripatos/roadmap/${id}` : '/peripatos/roadmap', label: 'Roadmap' }}
      title={id ? 'Editar formación' : 'Nueva formación'}
      subtitle="Una formación es una secuencia de lecturas, cuestionarios y laboratorios."
      onSubmit={() => editor.save.mutate(form)}
      saving={editor.save.isPending}
      error={editor.save.error ?? editor.remove.error}
      onDelete={id ? () => editor.remove.mutate() : undefined}
      deleteLabel="¿Borrar esta formación? Las lecturas, cuestionarios y laboratorios se conservan."
    >
      <Card>
        <div className="nt-form">
          <div className="nt-form-row">
            <TextField label="Título" required value={form.title} onChange={(e) => set({ title: e.target.value })} />
            <TextField label="Fecha objetivo (opcional)" type="date" value={form.target_date ?? ''} onChange={(e) => set({ target_date: e.target.value || null })} />
            <TextField label="Orden" type="number" min={0} value={form.order} onChange={(e) => set({ order: Number(e.target.value) || 0 })} />
          </div>
          <TextField label="Descripción (Markdown)" multiline rows={4} value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </div>
      </Card>

      <Card title="Pasos" icon="route" actions={<span className="nt-nav-count">{form.steps.length}</span>}>
        <div className="nt-form">
          {form.steps.length > 0 && (
            <ol className="pt-edit-list">
              {form.steps.map((step, index) => (
                <li key={step.id ?? `new-${index}`} className="pt-edit-choice">
                  <span className="nt-muted nt-mono">{index + 1}.</span>
                  <SelectField label={`Paso ${index + 1}`} value={stepValue(step)} onChange={(value) => set({ steps: form.steps.map((s, i) => (i === index ? parseStep(value, s.id) : s)) })}>
                    <ItemOptions catalog={catalog} />
                  </SelectField>
                  <RowTools index={index} count={form.steps.length} label={`el paso ${index + 1}`}
                    move={(from, to) => set({ steps: moved(form.steps, from, to) })}
                    remove={(i) => set({ steps: form.steps.filter((_, j) => j !== i) })} />
                </li>
              ))}
            </ol>
          )}
          {empty
            ? <p className="nt-muted">Crea antes alguna lectura, cuestionario o laboratorio para añadirlo como paso.</p>
            : (
              <div className="pt-edit-choice">
                <SelectField label="Añadir paso" value={adding} onChange={setAdding}>
                  <option value="">Elige qué añadir…</option>
                  <ItemOptions catalog={catalog} />
                </SelectField>
                <Button icon="plus" disabled={!adding} onClick={() => { set({ steps: [...form.steps, parseStep(adding)] }); setAdding('') }}>Añadir</Button>
              </div>
            )}
        </div>
      </Card>
    </EditorPage>
  )
}
