import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api } from '../../api/client'
import type { Lab, Material, QuizSummary, Training } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'

/** Crear y editar el catálogo es cosa de staff; el resto solo lo consulta */
export function useIsStaff(): boolean {
  return Boolean(useAuth().user?.is_staff)
}

export function moved<T>(items: T[], from: number, to: number): T[] {
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/** Carga, guarda y borra un elemento del catálogo. `id` undefined → alta */
export function useEditor<T extends { id?: number }>({ endpoint, id, invalidate, empty, done }: {
  endpoint: string
  id?: string
  invalidate: string[]
  empty: T
  /** A dónde ir tras guardar o borrar */
  done: (saved: T | null) => string
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const loaded = useQuery({ queryKey: ['manage', endpoint, id], queryFn: () => api<T>(`${endpoint}${id}/`), enabled: id !== undefined })
  const refresh = () => invalidate.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))

  const save = useMutation({
    mutationFn: (body: T | FormData) => {
      const init = body instanceof FormData ? { body } : { json: body }
      return id === undefined ? api<T>(endpoint, { method: 'POST', ...init }) : api<T>(`${endpoint}${id}/`, { method: 'PATCH', ...init })
    },
    onSuccess: (saved) => {
      refresh()
      queryClient.removeQueries({ queryKey: ['manage', endpoint] })
      navigate(done(saved))
    },
  })
  const remove = useMutation({
    mutationFn: () => api(`${endpoint}${id}/`, { method: 'DELETE' }),
    onSuccess: () => {
      refresh()
      navigate(done(null))
    },
  })
  return { initial: id === undefined ? empty : loaded.data, loading: id !== undefined && loaded.isPending, loadError: loaded.error, save, remove }
}

export interface Catalog {
  materials: Material[]
  quizzes: QuizSummary[]
  labs: Lab[]
  trainings: Training[]
}

/** Lo que se puede enlazar desde un paso de formación o un nodo de trayectoria */
export function useCatalog(): Catalog | undefined {
  const materials = useQuery({ queryKey: ['materials'], queryFn: () => api<Material[]>('/api/theory/materials/') })
  const quizzes = useQuery({ queryKey: ['quizzes'], queryFn: () => api<QuizSummary[]>('/api/quizzes/quizzes/') })
  const labs = useQuery({ queryKey: ['labs'], queryFn: () => api<Lab[]>('/api/labs/labs/') })
  const trainings = useQuery({ queryKey: ['trainings'], queryFn: () => api<Training[]>('/api/roadmap/trainings/') })
  if (!materials.data || !quizzes.data || !labs.data || !trainings.data) return undefined
  return { materials: materials.data, quizzes: quizzes.data, labs: labs.data, trainings: trainings.data }
}
