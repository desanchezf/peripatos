import { ApiError } from '../api/client'

const pad = (n: number) => String(n).padStart(2, '0')

/** Fecha ISO («2026-10-07») o fecha y hora ISO («2026-10-07T09:30:00+02:00», se toma el día local) → Date */
function toDate(value: string | Date): Date {
  if (typeof value !== 'string') return value
  if (value.length > 10) return new Date(value)
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** «07/10/2026» */
export function formatDay(value: string | Date): string {
  const date = toDate(value)
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** Tamaño de un fichero: «512 B», «1,5 MB» */
export function formatSize(bytes?: number | null): string {
  if (bytes == null) return ''
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: unit ? 1 : 0 }).format(value)} ${units[unit]}`
}

export function errorText(err: unknown): string {
  if (err instanceof ApiError || err instanceof Error) return err.message
  return ''
}
