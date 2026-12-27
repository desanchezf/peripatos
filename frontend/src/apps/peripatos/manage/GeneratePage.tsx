import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import type { Material } from '../types'
import { Button, Card, Icon, Loading, TextField } from '../ui'
import { errorText } from '../lib/format'
import { SelectField } from './kit'

export type GenerateKind = 'quiz' | 'lab' | 'training'

interface Job {
  id: number
  kind: GenerateKind
  status: 'pending' | 'running' | 'done' | 'failed'
  status_label: string
  error: string
  result_id: number | null
}
interface Chapter { index: number; number: number | null; title: string; pages: string }

const KINDS: Record<GenerateKind, {
  title: string
  back: { to: string; label: string }
  intro: string
  count: { label: string; initial: number; max: number }
  edit: (id: number) => string
  invalidate: string[]
}> = {
  quiz: {
    title: 'Generar cuestionario',
    back: { to: '/peripatos/quizzes', label: 'Cuestionarios' },
    intro: 'El modelo redacta las preguntas a partir del libro (o un capítulo) o del área que elijas. Después lo revisas en el editor.',
    count: { label: 'Número de preguntas', initial: 10, max: 30 },
    edit: (id) => `/peripatos/quizzes/${id}/edit`,
    invalidate: ['quizzes', 'dashboard'],
  },
  lab: {
    title: 'Generar laboratorio',
    back: { to: '/peripatos/labs', label: 'Laboratorios' },
    intro: 'El modelo prepara la teoría y los ejercicios para hacerlos en el ordenador, con cómo comprobar cada uno y sin soluciones.',
    count: { label: 'Número de ejercicios', initial: 5, max: 12 },
    edit: (id) => `/peripatos/labs/${id}/edit`,
    invalidate: ['labs', 'dashboard'],
  },
  training: {
    title: 'Generar formación',
    back: { to: '/peripatos/roadmap', label: 'Roadmap' },
    intro: 'El modelo elige y ordena las lecturas, cuestionarios y laboratorios que ya hay sobre el tema para montar el roadmap.',
    count: { label: 'Número máximo de pasos', initial: 8, max: 20 },
    edit: (id) => `/peripatos/roadmap/${id}/edit`,
    invalidate: ['trainings', 'dashboard'],
  },
}

export default function GeneratePage({ kind }: { kind: GenerateKind }) {
  const config = KINDS[kind]
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const materials = useQuery({ queryKey: ['materials'], queryFn: () => api<Material[]>('/api/theory/materials/') })

  const [material, setMaterial] = useState('')
  const [chapter, setChapter] = useState('')
  const [area, setArea] = useState('')
  const [count, setCount] = useState(String(config.count.initial))
  const [choices, setChoices] = useState('4')
  const [difficulty, setDifficulty] = useState('medium')
  const [topic, setTopic] = useState('')
  const [environment, setEnvironment] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [instructions, setInstructions] = useState('')
  const [jobId, setJobId] = useState<number | null>(null)
  const [seconds, setSeconds] = useState(0)

  const selected = materials.data?.find((m) => String(m.id) === material)
  const withChapters = kind !== 'training' && (selected?.format === 'pdf' || selected?.format === 'epub')
  const chapters = useQuery({
    queryKey: ['chapters', material],
    queryFn: () => api<Chapter[]>(`/api/generation/materials/${material}/chapters/`),
    enabled: withChapters,
    staleTime: Infinity,
  })

  const start = useMutation({
    mutationFn: () => api<Job>('/api/generation/jobs/', {
      method: 'POST',
      json: {
        kind,
        params: {
          material: material ? Number(material) : null,
          chapter: withChapters && chapter ? Number(chapter) : null,
          area,
          count: Number(count),
          difficulty,
          instructions,
          ...(kind === 'quiz' ? { choices: Number(choices), topic } : {}),
          ...(kind === 'lab' ? { environment } : {}),
          ...(kind === 'training' ? { target_date: targetDate || null } : {}),
        },
      },
    }),
    onSuccess: (job) => {
      setSeconds(0)
      setJobId(job.id)
    },
  })
  const job = useQuery({
    queryKey: ['generation', jobId],
    queryFn: () => api<Job>(`/api/generation/jobs/${jobId}/`),
    enabled: jobId !== null,
    refetchInterval: (query) => (['done', 'failed'].includes(query.state.data?.status ?? '') ? false : 2000),
  })
  const status = jobId === null ? null : job.data?.status ?? 'pending'
  const working = start.isPending || status === 'pending' || status === 'running'

  useEffect(() => {
    if (!working || jobId === null) return
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [working, jobId])

  useEffect(() => {
    if (job.data?.status === 'done' && job.data.result_id) {
      config.invalidate.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
      navigate(config.edit(job.data.result_id))
    }
  }, [job.data, config, navigate, queryClient])

  if (materials.error) throw materials.error
  if (materials.isPending) return <Loading />

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setJobId(null)
    start.mutate()
  }
  const failure = start.error ? errorText(start.error) || 'No se pudo empezar' : job.data?.status === 'failed' ? job.data.error || 'No se pudo generar' : job.error ? errorText(job.error) : ''

  return (
    <div className="nt-page">
      <form className="nt-form pt-editor" onSubmit={submit}>
        <header className="nt-page-head">
          <div>
            <Link to={config.back.to} className="pt-back"><Icon name="chevron-left" size={14} />{config.back.label}</Link>
            <h1 className="t-title-1">{config.title}</h1>
            <p className="nt-muted">{config.intro}</p>
          </div>
        </header>

        <Card title="De qué" icon="book">
          <div className="nt-form">
            <SelectField
              label={kind === 'training' ? 'Empezar por la lectura (opcional)' : 'Libro o material'}
              value={material}
              onChange={(value) => { setMaterial(value); setChapter('') }}
              hint={kind === 'training' ? undefined : 'Si no eliges ninguno, el modelo usa lo que sabe del área.'}
            >
              <option value="">— Ninguno —</option>
              {materials.data.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </SelectField>
            {withChapters && (
              <SelectField label="Capítulo" value={chapter} onChange={setChapter} hint={chapters.isPending ? 'Leyendo el índice…' : chapters.data?.length === 0 ? 'No se ha detectado el índice: se usa el principio del libro.' : 'Sin capítulo se usa el principio del libro.'}>
                <option value="">Todo el libro</option>
                {chapters.data?.map((c) => <option key={c.index} value={c.index}>{c.number ? `${c.number}. ` : ''}{c.title} (págs. {c.pages})</option>)}
              </SelectField>
            )}
            <TextField
              label={kind === 'training' ? 'Tema u objetivo' : 'Área o tema'}
              placeholder={kind === 'training' ? 'p. ej. Contenedores para backend' : 'p. ej. Redes, Kubernetes, SQL…'}
              value={area}
              onChange={(e) => setArea(e.target.value)}
              hint={material ? 'Opcional: centra lo generado en este tema.' : 'Escribe un área o elige un material.'}
            />
          </div>
        </Card>

        <Card title="Cómo" icon="settings">
          <div className="nt-form">
            <div className="nt-form-row">
              <TextField label={config.count.label} type="number" min={1} max={config.count.max} required value={count} onChange={(e) => setCount(e.target.value)} />
              {kind === 'quiz' && <TextField label="Respuestas por pregunta" type="number" min={2} max={6} required value={choices} onChange={(e) => setChoices(e.target.value)} />}
              <SelectField label="Nivel" value={difficulty} onChange={setDifficulty}>
                <option value="basic">Básico</option>
                <option value="medium">Intermedio</option>
                <option value="advanced">Avanzado</option>
              </SelectField>
            </div>
            {kind === 'quiz' && <TextField label="Tema del cuestionario (opcional)" placeholder="Si lo dejas vacío, el área" value={topic} onChange={(e) => setTopic(e.target.value)} />}
            {kind === 'lab' && <TextField label="Entorno o tecnología (opcional)" placeholder="p. ej. Python 3, Docker, Linux" value={environment} onChange={(e) => setEnvironment(e.target.value)} />}
            {kind === 'training' && <TextField label="Fecha objetivo (opcional)" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />}
            <TextField label="Indicaciones (opcional)" multiline rows={3} placeholder="Qué quieres que tenga en cuenta" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
          </div>
        </Card>

        {failure && <p className="pt-error" role="alert">{failure}</p>}
        <div className="nt-form-actions">
          {working && <span className="nt-muted" role="status">{job.data?.status_label ?? 'En cola'}… {seconds} s (con el modelo local puede tardar unos minutos)</span>}
          <Button variant="primary" type="submit" icon="spark" disabled={working || (!material && !area.trim())}>
            {working ? 'Generando…' : 'Generar'}
          </Button>
        </div>
      </form>
    </div>
  )
}
