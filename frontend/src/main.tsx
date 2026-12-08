import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { router } from './app/router'
import { ThemeProvider } from './app/ThemeProvider'
import { AuthProvider } from './auth/AuthContext'
import './styles/tokens.css'
import './styles/grafito.css'
import './styles/base.css'
import './styles/components.css'
import './styles/app.css'
import './styles/peripatos.css'
// Tailwind 4 sin preflight, con las utilidades del estilo común (design-system/sync.py)
import './styles/tailwind.css'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
