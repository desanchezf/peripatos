/** Ficheros que el usuario carga para crear o editar lecturas. */

export const isMarkdown = (file: File) => /\.(md|markdown)$/i.test(file.name) || file.type === 'text/markdown'

/** «Tema 1 - Intro.pdf» → «Tema 1 - Intro» */
export const titleFromFile = (name: string) => name.replace(/\.[^.]+$/, '').trim() || name

/** El texto de un fichero (con FileReader: File.text() no existe en todos los entornos, jsdom incluido). */
export function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error(`No se pudo leer ${file.name}`))
    reader.readAsText(file)
  })
}
