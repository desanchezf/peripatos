import { Activity, Bot, BookOpen, FlaskConical, LayoutDashboard, ListChecks, Map, Route } from 'lucide-react'
import { Navigate, useLocation } from 'react-router'
import { AppShell as TemplateShell, type AppSection } from '../apps/AppShell'
import { APP_ID } from '../app.config'
import { useAuth } from '../auth/AuthContext'
import { Loading } from '../components'

const SECTIONS: AppSection[] = [
  { to: '/', label: 'Panel', icon: LayoutDashboard, end: true },
  { to: '/readings', label: 'Lecturas', icon: BookOpen },
  { to: '/quizzes', label: 'Cuestionarios', icon: ListChecks },
  { to: '/labs', label: 'Laboratorios', icon: FlaskConical },
  { to: '/roadmap', label: 'Roadmap', icon: Map },
  { to: '/paths', label: 'Trayectorias', icon: Route },
  { to: '/assistant', label: 'Asistente', icon: Bot },
  { to: '/usage', label: 'Uso del asistente', icon: Activity },
]


/** Armazón: el marco de la plantilla (design-system) con las secciones de peripatos. Exige sesión. */
export default function AppShell() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  return <TemplateShell app={APP_ID} sections={SECTIONS} adminUrl={user.is_staff && '/admin/'} />
}
