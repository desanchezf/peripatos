import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { Button, Card, Icon, IconButton, TextField } from '../ui'
import { errorText, formatSize } from '../lib/format'
import { isMarkdown, readText, titleFromFile } from '../lib/files'
import { SelectField } from './kit'

/** Alta de lecturas: se cargan uno o varios ficheros y cada uno es una tarjeta con sus campos, que se guarda sola
 *  o con «Guardar todo». PDF y EPUB se suben como fichero; Markdown se lee aquí y se guarda como contenido. */

type Kind = 'reading' | 'theory'

interface Item {
  key: string
  file: File
  title: string
  kind: Kind
  source_url: string
  saving: boolean
  error: string
}

interface Saved {
  id: number
  title: string
}

const ENDPOINT = '/api/theory/manage/materials/'
const MAX_SIZE = 100 * 1024 * 1024
const ACCEPT = '.pdf,.epub,.md,.markdown,application/pdf,application/epub+zip,text/markdown'

const isAccepted = (file: File) => isMarkdown(file) || /\.(pdf|epub)$/i.test(file.name)
const formatOf = (file: File) => (isMarkdown(file) ? 'Markdown' : file.name.split('.').pop()?.toUpperCase() ?? '')

async function upload(item: Item): Promise<Saved> {
  const body = new FormData()
  body.append('title', item.title.trim() || titleFromFile(item.file.name))
  body.append('kind', item.kind)
  body.append('source_url', item.source_url.trim())
  if (isMarkdown(item.file)) body.append('content', await readText(item.file))
  else body.append('file', item.file)
  return api<Saved>(ENDPOINT, { method: 'POST', body })
}

export default function MaterialUpload() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<Item[]>([])
  const [saved, setSaved] = useState<Saved[]>([])
  const [rejected, setRejected] = useState<string[]>([])
  const [savingAll, setSavingAll] = useState(false)
  const [dragging, setDragging] = useState(false)

  const update = (key: string, patch: Partial<Item>) => setItems((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)))
  const drop = (key: string) => setItems((list) => list.filter((item) => item.key !== key))
  const refresh = () => ['materials', 'material', 'dashboard'].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))

  const load = (files: FileList | File[]) => {
    const list = Array.from(files)
    setRejected(list.filter((file) => !isAccepted(file)).map((file) => file.name))
    const added = list.filter(isAccepted).map((file) => ({
      key: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
      file, title: titleFromFile(file.name), kind: 'reading' as Kind, source_url: '', saving: false, error: '',
    }))
    setItems((current) => [...current, ...added])
  }

  /** Guarda una tarjeta; si sale bien la quita de la carga. Devuelve si se guardó. */
  const save = async (item: Item): Promise<boolean> => {
    if (item.file.size > MAX_SIZE) return false
    update(item.key, { saving: true, error: '' })
    try {
      const created = await upload(item)
      setSaved((list) => [...list, { id: created.id, title: created.title }])
      drop(item.key)
      return true
    } catch (err) {
      update(item.key, { saving: false, error: errorText(err) || 'No se pudo guardar.' })
      return false
    }
  }

  const saveOne = async (item: Item) => {
    await save(item)
    refresh()
  }

  // Una petición tras otra: cada fichero puede llegar a 100 MB
  const saveAll = async () => {
    setSavingAll(true)
    let failed = false
    for (const item of items) failed = !(await save(item)) || failed
    setSavingAll(false)
    refresh()
    if (!failed) navigate('/peripatos/readings')
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files.length) load(event.dataTransfer.files)
  }

  const pending = items.filter((item) => item.file.size <= MAX_SIZE)
  const busy = savingAll || items.some((item) => item.saving)

  return (
    <div
      className={['nt-page', 'pt-upload', dragging && 'is-dragging'].filter(Boolean).join(' ')}
      onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
      onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false) }}
      onDrop={onDrop}
    >
      <header className="nt-page-head">
        <div>
          <Link to="/peripatos/readings" className="pt-back"><Icon name="chevron-left" size={14} />Lecturas</Link>
          <h1 className="t-title-1">Nueva lectura</h1>
          <p className="nt-muted">Carga uno o varios PDF, EPUB o Markdown: cada fichero es una lectura.</p>
        </div>
        <div className="nt-toolbar">
          <Button variant="primary" icon="upload" onClick={() => input.current?.click()} disabled={savingAll}>Cargar ficheros</Button>
        </div>
      </header>
      <input
        ref={input} type="file" multiple accept={ACCEPT} hidden aria-label="Ficheros"
        onChange={(event) => { if (event.target.files) load(event.target.files); event.target.value = '' }}
      />

      {saved.length > 0 && (
        <p className="pt-upload-saved" role="status">
          <Icon name="check" size={14} />
          {saved.length === 1 ? 'Guardada' : `Guardadas ${saved.length}`}:{' '}
          {saved.map((item, index) => (
            <span key={item.id}>{index > 0 && ', '}<Link to={`/peripatos/readings/${item.id}`}>{item.title}</Link></span>
          ))}
        </p>
      )}
      {rejected.length > 0 && (
        <p className="pt-error" role="alert">Solo se admiten PDF, EPUB y Markdown. No se han cargado: {rejected.join(', ')}.</p>
      )}

      {items.length === 0 ? (
        <button type="button" className="pt-upload-drop" onClick={() => input.current?.click()}>
          <Icon name="upload" size={24} />
          <strong>Pulsa «Cargar ficheros» o arrastra aquí los ficheros</strong>
          <span className="nt-muted">PDF o EPUB de hasta 100 MB, o Markdown. Podrás revisar el título y el tipo de cada uno antes de guardar.</span>
        </button>
      ) : (
        <div className="pt-upload-list">
          {items.map((item) => {
            const tooBig = item.file.size > MAX_SIZE
            return (
              <Card
                key={item.key}
                icon="file"
                title={`${item.file.name} · ${formatOf(item.file)} · ${formatSize(item.file.size)}`}
                actions={
                  <div className="pt-upload-card-actions">
                    <Button size="sm" icon="check" disabled={tooBig || item.saving || savingAll} onClick={() => saveOne(item)}>
                      {item.saving ? 'Guardando…' : 'Guardar'}
                    </Button>
                    <IconButton icon="x" label={`Quitar ${item.file.name} de la carga`} disabled={item.saving} onClick={() => drop(item.key)} />
                  </div>
                }
              >
                <div className="nt-form">
                  {tooBig && <p className="pt-error" role="alert">Supera los 100 MB: quítalo de la carga.</p>}
                  {item.error && <p className="pt-error" role="alert">{item.error}</p>}
                  <div className="nt-form-row">
                    <TextField label="Título" required value={item.title} onChange={(e) => update(item.key, { title: e.target.value })} />
                    <SelectField label="Tipo" value={item.kind} onChange={(kind) => update(item.key, { kind: kind as Kind })}>
                      <option value="reading">Lectura</option>
                      <option value="theory">Teoría</option>
                    </SelectField>
                  </div>
                  <TextField
                    label="Enlace (opcional)" type="url" placeholder="https://" value={item.source_url}
                    onChange={(e) => update(item.key, { source_url: e.target.value })}
                  />
                </div>
              </Card>
            )
          })}
          <footer className="pt-upload-foot">
            <span className="nt-muted">{items.length} {items.length === 1 ? 'fichero cargado' : 'ficheros cargados'}</span>
            <Button variant="primary" icon="check" disabled={busy || pending.length === 0} onClick={saveAll}>
              {savingAll ? 'Guardando…' : 'Guardar todo'}
            </Button>
          </footer>
        </div>
      )}
    </div>
  )
}
