import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { Button, Icon, IconButton, type IconName } from '../ui'
import { errorText } from '../lib/format'
import { useIsStaff } from './hooks'

/** Botón-enlace que solo ve staff */
export function StaffLink({ to, icon = 'plus', variant = 'primary', children }: { to: string; icon?: IconName; variant?: 'primary' | 'secondary' | 'ghost'; children: ReactNode }) {
  if (!useIsStaff()) return null
  return (
    <Link to={to} className={['nt-btn', variant !== 'secondary' && `nt-btn-${variant}`, 'nt-btn-sm'].filter(Boolean).join(' ')}>
      <Icon name={icon} size={14} />{children}
    </Link>
  )
}

/** Botón de borrar que solo ve staff, junto a «Editar» en las páginas de detalle: confirma, borra y vuelve a `to` */
export function StaffDelete({ endpoint, confirm, invalidate, to, variant = 'secondary' }: {
  endpoint: string
  confirm: string
  invalidate: string[]
  to: string
  variant?: 'secondary' | 'ghost'
}) {
  const isStaff = useIsStaff()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const remove = useMutation({
    mutationFn: () => api(endpoint, { method: 'DELETE' }),
    onSuccess: () => {
      invalidate.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
      queryClient.removeQueries({ queryKey: ['manage'] })
      navigate(to)
    },
    onError: (err) => window.alert(errorText(err) || 'No se pudo borrar.'),
  })
  if (!isStaff) return null
  return (
    <button
      type="button"
      className={['nt-btn', variant === 'ghost' && 'nt-btn-ghost', 'nt-btn-sm'].filter(Boolean).join(' ')}
      disabled={remove.isPending}
      onClick={() => { if (window.confirm(confirm)) remove.mutate() }}
    >
      <Icon name="trash" size={14} />Eliminar
    </button>
  )
}

export function SelectField({ label, value, onChange, children, hint }: { label: string; value: string | number; onChange: (value: string) => void; children: ReactNode; hint?: string }) {
  const id = useId()
  return (
    <div className="nt-field">
      <label className="nt-field-label" htmlFor={id}>{label}</label>
      <div className="nt-field-wrap">
        <select id={id} className="nt-field-control" value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
        <Icon name="chevron-down" size={14} className="nt-select-caret" />
      </div>
      {hint && <span className="nt-field-hint">{hint}</span>}
    </div>
  )
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="nt-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="nt-check-box" aria-hidden>{checked && <Icon name="check" size={12} />}</span>
      <span className="nt-check-label">{label}</span>
    </label>
  )
}

/** Mover, quitar: acciones de una fila de una lista editable */
export function RowTools({ index, count, label, move, remove }: { index: number; count: number; label: string; move: (from: number, to: number) => void; remove: (index: number) => void }) {
  return (
    <span className="pt-edit-tools">
      <IconButton icon="chevron-down" label={`Subir ${label}`} className="pt-flip" disabled={index === 0} onClick={() => move(index, index - 1)} />
      <IconButton icon="chevron-down" label={`Bajar ${label}`} disabled={index === count - 1} onClick={() => move(index, index + 1)} />
      <IconButton icon="trash" label={`Quitar ${label}`} onClick={() => remove(index)} />
    </span>
  )
}

/** Esqueleto de un formulario de alta o edición */
export function EditorPage({ back, title, subtitle, onSubmit, saving, error, onDelete, deleteLabel, children, wide }: {
  back: { to: string; label: string }
  title: string
  subtitle?: string
  onSubmit: () => void
  saving: boolean
  error: unknown
  onDelete?: () => void
  deleteLabel?: string
  children: ReactNode
  wide?: boolean
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
  }
  const message = error ? errorText(error) || 'No se pudo guardar' : ''
  return (
    <div className={['nt-page', wide && 'nt-page-wide'].filter(Boolean).join(' ')}>
      <form className="nt-form pt-editor" onSubmit={submit}>
        <header className="nt-page-head">
          <div>
            <Link to={back.to} className="pt-back"><Icon name="chevron-left" size={14} />{back.label}</Link>
            <h1 className="t-title-1">{title}</h1>
            {subtitle && <p className="nt-muted">{subtitle}</p>}
          </div>
          <div className="nt-toolbar">
            {onDelete && (
              <Button variant="ghost" icon="trash" onClick={() => { if (window.confirm(deleteLabel ?? '¿Borrar?')) onDelete() }}>Borrar</Button>
            )}
            <Button variant="primary" type="submit" icon="check" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
          </div>
        </header>
        {message && <p className="pt-error" role="alert">{message}</p>}
        {children}
      </form>
    </div>
  )
}

