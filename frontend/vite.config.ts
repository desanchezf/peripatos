import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// En Docker el backend es http://backend:8000; fuera de Docker, el puerto publicado
const backend = process.env.BACKEND_URL ?? 'http://localhost:8006'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Los ficheros de la plantilla (design-system/sync.py) importan react-router-dom; aquí es react-router
  resolve: { alias: { 'react-router-dom': 'react-router' } },
  server: {
    // Mismo origen para el navegador: la sesión y el CSRF de Django funcionan sin CORS
    proxy: {
      '/api': { target: backend, changeOrigin: true },
      '^/admin/': { target: backend, changeOrigin: true },
      '/static': { target: backend, changeOrigin: true },
      '/private': { target: backend, changeOrigin: true },
    },
  },
})
