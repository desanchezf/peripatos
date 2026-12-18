import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { api } from '../../api/client'
import { Badge, Button, Card, Icon, IconButton, Loading, TextField } from '../../components'
import { errorText } from '../../lib/format'
import { Checkbox, SelectField } from './kit'
import { useIsStaff } from './hooks'

type Provider = 'anthropic' | 'ollama'
interface ModelRow {
  id: number
  provider: Provider
  provider_label: string
  name: string
  display_name: string
  position: number
  is_active: boolean
  available: boolean
}
interface Providers { anthropic_configured: boolean; ollama_url: string; ollama_models: string[]; ollama_error: string }

const ENDPOINT = '/api/assistant/manage/models/'

export default function ModelsPage() {
  const staff = useIsStaff()
  const queryClient = useQueryClient()
  const models = useQuery({ queryKey: ['manage-models'], queryFn: () => api<ModelRow[]>(ENDPOINT), enabled: staff })
  const providers = useQuery({ queryKey: ['manage-providers'], queryFn: () => api<Providers>('/api/assistant/manage/providers/'), enabled: staff })
  const [provider, setProvider] = useState<Provider>('ollama')
  const [name, setName] = useState('')
  const [displayName, setDisplayName] = useState('')

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['manage-models'] })
    queryClient.invalidateQueries({ queryKey: ['llm-models'] })
  }
  const add = useMutation({
    mutationFn: () => api(ENDPOINT, { method: 'POST', json: { provider, name: name.trim(), display_name: displayName.trim(), position: models.data?.length ?? 0 } }),
    onSuccess: () => { setName(''); setDisplayName(''); refresh() },
  })
  const update = useMutation({
    mutationFn: ({ id, ...patch }: Partial<ModelRow> & { id: number }) => api(`${ENDPOINT}${id}/`, { method: 'PATCH', json: patch }),
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: (id: number) => api(`${ENDPOINT}${id}/`, { method: 'DELETE' }), onSuccess: refresh })

  if (!staff) return <Navigate to="/assistant" replace />
  if (models.error) throw models.error
  if (models.isPending) return <Loading />

  const installed = providers.data?.ollama_models ?? []
  const missing = installed.filter((tag) => !models.data.some((m) => m.provider === 'ollama' && m.name === tag))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) add.mutate()
  }
  const error = add.error ?? update.error ?? remove.error

  return (
    <div className="nt-page">
      <header className="nt-page-head">
        <div>
          <Link to="/assistant" className="pt-back"><Icon name="chevron-left" size={14} />Asistente</Link>
          <h1 className="t-title-1">Modelos del asistente</h1>
          <p className="nt-muted">El primero disponible es el predeterminado.</p>
        </div>
      </header>

      <Card title="Proveedores" icon="plug">
        <ul className="pt-list">
          <li className="pt-row">
            <span className="nt-grow">Claude (Anthropic)</span>
            {providers.data?.anthropic_configured
              ? <Badge tone="success" icon="check">ANTHROPIC_API_KEY definida</Badge>
              : <Badge tone="warning" icon="alert">Falta ANTHROPIC_API_KEY en el .env</Badge>}
          </li>
          <li className="pt-row">
            <span className="nt-grow">Ollama <span className="nt-muted nt-mono">{providers.data?.ollama_url}</span></span>
            {providers.isPending ? <Badge>Comprobando…</Badge> : providers.data?.ollama_error
              ? <Badge tone="warning" icon="alert">Sin conexión</Badge>
              : <Badge tone="success" icon="check">{installed.length} modelos descargados</Badge>}
          </li>
        </ul>
        {providers.data?.ollama_error && <p className="nt-muted t-caption">{providers.data.ollama_error} Arranca Ollama en el Mac (ollama serve) y descarga un modelo con ollama pull.</p>}
      </Card>

      <Card title="Catálogo" icon="chat" padding={false} actions={<span className="nt-nav-count">{models.data.length}</span>}>
        {models.data.length === 0 && <p className="pt-card-note nt-muted">Todavía no hay modelos.</p>}
        <ul className="pt-list">
          {models.data.map((model, index) => (
            <li key={model.id} className="pt-row">
              <span className="nt-grow nt-ellipsis">
                <strong>{model.display_name || model.name}</strong> <span className="nt-muted nt-mono t-caption">{model.provider_label} · {model.name}</span>
              </span>
              {!model.available && model.is_active && <Badge tone="warning">No disponible</Badge>}
              <Checkbox label="Activo" checked={model.is_active} onChange={(is_active) => update.mutate({ id: model.id, is_active })} />
              <IconButton icon="chevron-down" label="Subir" className="pt-flip" disabled={index === 0}
                onClick={() => { const prev = models.data[index - 1]; update.mutate({ id: model.id, position: prev.position - 1 }) }} />
              <IconButton icon="trash" label={`Quitar ${model.display_name || model.name}`} onClick={() => { if (window.confirm('¿Quitar este modelo del catálogo?')) remove.mutate(model.id) }} />
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Añadir modelo" icon="plus">
        <form className="nt-form" onSubmit={submit}>
          <div className="nt-form-row">
            <SelectField label="Proveedor" value={provider} onChange={(value) => { setProvider(value as Provider); setName('') }}>
              <option value="ollama">Ollama (local)</option>
              <option value="anthropic">Anthropic (Claude)</option>
            </SelectField>
            {provider === 'ollama' && missing.length > 0
              ? (
                <SelectField label="Modelo descargado" value={name} onChange={setName}>
                  <option value="">Elige un modelo…</option>
                  {missing.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                </SelectField>
              )
              : <TextField label="Identificador" required placeholder={provider === 'ollama' ? 'qwen3:4b' : 'claude-sonnet-5-5'} value={name} onChange={(e) => setName(e.target.value)} />}
            <TextField label="Nombre visible (opcional)" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          {error && <p className="pt-error" role="alert">{errorText(error) || 'No se pudo guardar'}</p>}
          <div className="nt-form-actions">
            <Button variant="primary" type="submit" icon="plus" disabled={!name.trim() || add.isPending}>Añadir</Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
