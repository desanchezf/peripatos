/// <reference types="vite/client" />

// Los ficheros de la plantilla importan react-router-dom: aquí es react-router (alias en vite.config.ts)
declare module 'react-router-dom' {
  export * from 'react-router'
}
