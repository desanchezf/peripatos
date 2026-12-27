import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, authHeaders } from '../api'
import type { Material } from '../types'
import { Badge, EmptyState, Icon, Loading, TextField } from '../ui'
import { StaffLink } from '../manage/kit'

const FORMAT_LABEL = { pdf: 'PDF', epub: 'EPUB', text: 'Texto' }

/** Minúsculas y sin acentos: «Español» se encuentra escribiendo «espanol». */
export const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** La miniatura va por la API con el token (un <img src> no lo manda): se descarga una vez por sesión. */
function useCover(url: string | null | undefined) {
  return useQuery({
    queryKey: ['cover', url],
    enabled: Boolean(url),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    queryFn: async () => {
      const response = await fetch(url!, { headers: authHeaders() })
      if (!response.ok) return null
      return URL.createObjectURL(await response.blob())
    },
  }).data
}

function Cover({ material }: { material: Material }) {
  const src = useCover(material.cover_url)
  return (
    <div className="pt-book-cover" aria-hidden="true">
      {src ? <img src={src} alt="" loading="lazy" /> : (
        <span className="pt-book-cover-empty">
          <Icon name={material.format === 'text' ? 'note' : 'book'} size={28} />
          {FORMAT_LABEL[material.format] ?? material.format}
        </span>
      )}
    </div>
  )
}

function BookCard({ material }: { material: Material }) {
  const { percent, finished } = material.progress
  return (
    <li>
      <Link className="pt-book" to={`/peripatos/readings/${material.id}`} title={material.title}>
        <Cover material={material} />
        <div className="pt-book-body">
          <strong className="pt-book-title">{material.title}</strong>
          <div className="pt-book-meta">
            <Badge>{FORMAT_LABEL[material.format] ?? material.format}</Badge>
            <Badge tone="secondary">{material.kind_label}</Badge>
            {finished && <Badge tone="success" icon="check">Leída</Badge>}
          </div>
          {!finished && percent > 0 && (
            <div className="pt-book-progress">
              <progress className="nt-progress" value={percent} max={100} aria-label={`${Math.round(percent)} % leído`} />
              <span className="nt-muted">{percent < 1 ? "<1" : Math.floor(percent)} %</span>
            </div>
          )}
        </div>
      </Link>
    </li>
  )
}

export default function ReadingsPage() {
  const { data, isPending, error } = useQuery({ queryKey: ['materials'], queryFn: () => api<Material[]>('/api/theory/materials/') })
  const [search, setSearch] = useState('')
  if (error) throw error
  if (isPending) return <Loading />

  const query = normalize(search)
  const shown = query ? data.filter((m) => normalize(m.title).includes(query)) : data
  const groups = [
    { title: 'Seguir leyendo', items: shown.filter((m) => !m.progress.finished && m.progress.percent > 0) },
    { title: 'Pendientes', items: shown.filter((m) => !m.progress.finished && m.progress.percent === 0) },
    { title: 'Terminadas', items: shown.filter((m) => m.progress.finished) },
  ].filter((group) => group.items.length > 0)

  return (
    <div className="nt-page nt-page-wide">
      <header className="nt-page-head">
        <div>
          <h1 className="t-title-1">Lecturas</h1>
          <p className="nt-muted">Teoría y libros, y continúa siempre por donde ibas.</p>
        </div>
        {data.length > 0 && <StaffLink to="/peripatos/readings/new" icon="upload">Subir lectura</StaffLink>}
      </header>
      {data.length === 0 && <EmptyState icon="book" title="Aún no hay lecturas" create={{ to: '/peripatos/readings/new', label: 'Subir lectura' }} />}
      {data.length > 0 && (
        <div className="pt-books-search">
          <TextField
            icon="search" type="search" placeholder="Buscar por nombre" aria-label="Buscar por nombre"
            value={search} onChange={(e) => setSearch(e.target.value)}
          />
          {query && <span className="nt-muted" role="status">{shown.length} de {data.length}</span>}
        </div>
      )}
      {query && shown.length === 0 && <p className="nt-muted">No hay ninguna lectura que contenga «{search.trim()}».</p>}
      {groups.map((group) => (
        <section key={group.title} className="pt-books-group" aria-label={group.title}>
          <h2 className="pt-books-heading">{group.title} <span className="nt-nav-count">{group.items.length}</span></h2>
          <ul className="pt-books">
            {group.items.map((material) => <BookCard key={material.id} material={material} />)}
          </ul>
        </section>
      ))}
    </div>
  )
}
