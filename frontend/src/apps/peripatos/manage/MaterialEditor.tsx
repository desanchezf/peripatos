import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Card, Loading, TextField } from '../ui'
import { formatSize } from '../lib/format'
import { isMarkdown, readText } from '../lib/files'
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

export default function MaterialEditor() {
  const { id } = useParams()
  const editor = useEditor<MaterialForm>({
    endpoint: '/api/theory/manage/materials/', id, empty: EMPTY, invalidate: ['materials', 'material', 'dashboard'],
    done: (saved) => (saved ? `/peripatos/readings/${saved.id}` : '/peripatos/readings'),
  })
  const [draft, setForm] = useState<MaterialForm | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [removeFile, setRemoveFile] = useState(false)
  const form = draft ?? editor.initial ?? null

  if (editor.loadError) throw editor.loadError
  if (!form) return <Loading />
  const set = (patch: Partial<MaterialForm>) => setForm({ ...form, ...patch })
  const tooBig = Boolean(file && file.size > MAX_SIZE)
  // Un Markdown no se sube como fichero: su texto pasa a ser el contenido
  const pick = async (picked: File | null) => {
    editor.save.reset()
    if (picked && isMarkdown(picked)) {
      setFile(null)
      set({ content: await readText(picked) })
    } else setFile(picked)
  }

  const submit = () => {
    if (tooBig) return
    const body = new FormData()
    body.append('title', form.title)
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
      title="Editar lectura"
      subtitle="Sube un PDF o EPUB, o un Markdown (o escríbelo abajo)."
      onSubmit={submit}
      saving={editor.save.isPending}
      error={tooBig ? new Error('El fichero no puede superar los 100 MB.') : editor.save.error ?? editor.remove.error}
      onDelete={id ? () => editor.remove.mutate() : undefined}
      deleteLabel="¿Borrar esta lectura? Se pierden también el progreso, los marcadores y las notas."
    >
      <Card>
        <div className="nt-form">
          <div className="nt-form-row">
            <TextField label="Título" required value={form.title} onChange={(e) => set({ title: e.target.value })} />
            <SelectField label="Tipo" value={form.kind} onChange={(kind) => set({ kind: kind as MaterialForm['kind'] })}>
              <option value="reading">Lectura</option>
              <option value="theory">Teoría</option>
            </SelectField>
          </div>
          <div className="nt-field">
            <label className="nt-field-label" htmlFor="pt-material-file">Fichero PDF, EPUB (máx. 100 MB) o Markdown</label>
            <input id="pt-material-file" className="nt-field-control" type="file" accept=".pdf,.epub,.md,.markdown,application/pdf,application/epub+zip,text/markdown"
              onChange={(e) => void pick(e.target.files?.[0] ?? null)} />
            {file && <span className="nt-field-hint">{file.name} · {formatSize(file.size)}</span>}
            {!file && form.file_name && (
              <span className="pt-edit-file nt-field-hint">
                Actual: {form.file_name}
                <Checkbox label="Quitar el fichero" checked={removeFile} onChange={setRemoveFile} />
              </span>
            )}
          </div>
          <TextField label="Enlace (opcional)" type="url" placeholder="https://" value={form.source_url} onChange={(e) => set({ source_url: e.target.value })} />
          <TextField label="Contenido en Markdown" hint="Se muestra cuando no hay fichero." multiline rows={12} value={form.content} onChange={(e) => set({ content: e.target.value })} />
        </div>
      </Card>
    </EditorPage>
  )
}
