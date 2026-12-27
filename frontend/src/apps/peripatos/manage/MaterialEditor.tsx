import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { Card, Loading, TextField } from '../ui'
import { formatSize } from '../lib/format'
import { Checkbox, EditorPage, SelectField } from './kit'
import { useEditor } from './hooks'

interface MaterialForm {
  id?: number
  title: string
  kind: 'theory' | 'reading'
  content: string
  source_url: string
  file_name?: string | null
}

const EMPTY: MaterialForm = { title: '', kind: 'reading', content: '', source_url: '' }
const MAX_SIZE = 100 * 1024 * 1024
const ENDPOINT = '/api/theory/manage/materials/'

/** «Tema 1 - Intro.pdf» → «Tema 1 - Intro» */
const titleFromFile = (name: string) => name.replace(/\.[^.]+$/, '').trim() || name

export default function MaterialEditor() {
  const { id } = useParams()
  const editor = useEditor<MaterialForm>({
    endpoint: ENDPOINT, id, empty: EMPTY, invalidate: ['materials', 'material', 'dashboard'],
    done: (saved) => (saved ? `/peripatos/readings/${saved.id}` : '/peripatos/readings'),
  })
  const [draft, setForm] = useState<MaterialForm | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [removeFile, setRemoveFile] = useState(false)
  const form = draft ?? editor.initial ?? null
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  // Alta con varios ficheros: una lectura por fichero, una petición tras otra (cada una puede llegar a 100 MB)
  const bulk = useMutation({
    mutationFn: async ({ base, list }: { base: MaterialForm; list: File[] }) => {
      for (const [index, item] of list.entries()) {
        const body = new FormData()
        body.append('title', titleFromFile(item.name))
        body.append('kind', base.kind)
        body.append('content', '')
        body.append('source_url', base.source_url)
        body.append('file', item)
        try {
          await api(ENDPOINT, { method: 'POST', body })
        } catch (err) {
          const done = index ? ` Se subieron ${index} de ${list.length}.` : ''
          throw new Error(`No se pudo subir «${item.name}»: ${err instanceof Error ? err.message : err}.${done}`)
        }
      }
    },
    onSettled: () => ['materials', 'material', 'dashboard'].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    onSuccess: () => navigate('/peripatos/readings'),
  })

  if (editor.loadError) throw editor.loadError
  if (!form) return <Loading />
  const set = (patch: Partial<MaterialForm>) => setForm({ ...form, ...patch })
  const file = files.length === 1 ? files[0] : null
  const many = files.length > 1
  const tooBig = files.filter((item) => item.size > MAX_SIZE)

  const submit = () => {
    if (tooBig.length) return
    if (many) return bulk.mutate({ base: form, list: files })
    const body = new FormData()
    body.append('title', form.title.trim() || (file ? titleFromFile(file.name) : ''))
    body.append('kind', form.kind)
    body.append('content', form.content)
    body.append('source_url', form.source_url)
    if (file) body.append('file', file)
    else if (removeFile) body.append('remove_file', 'true')
    editor.save.mutate(body)
  }

  return (
    <EditorPage
      back={{ to: id ? `/peripatos/readings/${id}` : '/peripatos/readings', label: 'Lecturas' }}
      title={id ? 'Editar lectura' : 'Nueva lectura'}
      subtitle={id ? 'Sube un PDF o EPUB, o escribe el contenido en Markdown.' : 'Sube uno o varios PDF o EPUB (una lectura por fichero), o escribe el contenido en Markdown.'}
      onSubmit={submit}
      saving={editor.save.isPending || bulk.isPending}
      error={tooBig.length
        ? new Error(`Cada fichero puede tener como mucho 100 MB: ${tooBig.map((item) => item.name).join(', ')}.`)
        : bulk.error ?? editor.save.error ?? editor.remove.error}
      onDelete={id ? () => editor.remove.mutate() : undefined}
      deleteLabel="¿Borrar esta lectura? Se pierden también el progreso, los marcadores y las notas."
    >
      <Card>
        <div className="nt-form">
          <div className="nt-form-row">
            <TextField
              label="Título" required={files.length === 0} disabled={many} value={many ? '' : form.title}
              placeholder={many ? 'El nombre de cada fichero' : file ? titleFromFile(file.name) : undefined}
              onChange={(e) => set({ title: e.target.value })}
            />
            <SelectField label="Tipo" value={form.kind} onChange={(kind) => set({ kind: kind as MaterialForm['kind'] })}>
              <option value="reading">Lectura</option>
              <option value="theory">Teoría</option>
            </SelectField>
          </div>
          <div className="nt-field">
            <label className="nt-field-label" htmlFor="pt-material-file">
              {id ? 'Fichero PDF o EPUB (máx. 100 MB)' : 'Ficheros PDF o EPUB (máx. 100 MB cada uno)'}
            </label>
            <input id="pt-material-file" className="nt-field-control" type="file" multiple={!id} accept=".pdf,.epub,application/pdf,application/epub+zip"
              onChange={(e) => { editor.save.reset(); bulk.reset(); setFiles(Array.from(e.target.files ?? [])) }} />
            {file && <span className="nt-field-hint">{file.name} · {formatSize(file.size)}</span>}
            {many && (
              <span className="nt-field-hint">
                Se crearán {files.length} lecturas, una por fichero, con su nombre como título
                ({formatSize(files.reduce((sum, item) => sum + item.size, 0))} en total). El enlace y el tipo se aplican a todas.
              </span>
            )}
            {!file && form.file_name && (
              <span className="pt-edit-file nt-field-hint">
                Actual: {form.file_name}
                <Checkbox label="Quitar el fichero" checked={removeFile} onChange={setRemoveFile} />
              </span>
            )}
          </div>
          <TextField label="Enlace (opcional)" type="url" placeholder="https://" value={form.source_url} onChange={(e) => set({ source_url: e.target.value })} />
          <TextField label="Contenido en Markdown" hint="Se muestra cuando no hay fichero." disabled={many} multiline rows={12} value={form.content} onChange={(e) => set({ content: e.target.value })} />
        </div>
      </Card>
    </EditorPage>
  )
}
