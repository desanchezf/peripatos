import { authHeaders } from '../api'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'
import { IconButton } from '../ui'
import type { TocItem, ViewerProps } from './viewer'

// pdf.js usa APIs muy recientes: el worker legacy y este polyfill lo mantienen en navegadores de hace unos meses
// ?v=2: antes nginx servía el .mjs como octet-stream y los navegadores guardaron esa respuesta (immutable, un año);
// con otra URL se pide de nuevo.
pdfjs.GlobalWorkerOptions.workerSrc = `${new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url)}?v=2`
for (const type of [Map, WeakMap]) {
  const proto = type.prototype as unknown as Record<string, unknown>
  proto.getOrInsertComputed ??= function (this: Map<unknown, unknown>, key: unknown, compute: (key: unknown) => unknown) {
    if (!this.has(key)) this.set(key, compute(key))
    return this.get(key)
  }
}

interface OutlineNode {
  title: string
  dest: string | unknown[] | null
  items: OutlineNode[]
}

async function flattenOutline(pdf: PDFDocumentProxy, nodes: OutlineNode[], depth = 0): Promise<TocItem[]> {
  const items: TocItem[] = []
  for (const node of nodes) {
    try {
      const dest = typeof node.dest === 'string' ? await pdf.getDestination(node.dest) : node.dest
      if (dest) {
        const page = await pdf.getPageIndex(dest[0] as Parameters<PDFDocumentProxy['getPageIndex']>[0])
        items.push({ label: node.title, location: String(page + 1), depth })
      }
    } catch {
      // Una entrada del índice rota no debe dejar el documento sin índice
    }
    items.push(...(await flattenOutline(pdf, node.items ?? [], depth + 1)))
  }
  return items
}

type Mode = 'page' | 'scroll'
const MODE_KEY = 'peripatos:pdf-mode'
// Páginas dibujadas por encima y por debajo de la vista en modo continuo (el resto, un hueco de su altura)
const AHEAD = '1500px 0px'

const storedMode = (): Mode => (localStorage.getItem(MODE_KEY) === 'scroll' ? 'scroll' : 'page')

/** Modo continuo: una página solo se dibuja cuando está cerca de la vista; mientras, ocupa su altura estimada. */
function LazyPage({ number, width, height, root, onRef }: {
  number: number
  width: number
  height: number
  root: HTMLDivElement | null
  onRef: (number: number, element: HTMLDivElement | null) => void
}) {
  const [near, setNear] = useState(false)
  const box = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const element = box.current
    if (!element || !root) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root, rootMargin: AHEAD })
    observer.observe(element)
    return () => observer.disconnect()
  }, [root])
  return (
    <div
      ref={(element) => { box.current = element; onRef(number, element) }}
      className="pt-pdf-sheet"
      data-page={number}
      style={{ minHeight: height }}
    >
      {near && <Page pageNumber={number} width={width} loading={null} />}
    </div>
  )
}

export default function PdfView({ url, initial, onPlace, onToc, ref }: ViewerProps) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  // react-pdf vuelve a cargar si cambia el objeto: el mismo mientras no cambie la URL
  const file = useMemo(() => ({ url, httpHeaders: authHeaders() }), [url])
  const [page, setPage] = useState(() => Number(initial) || 1)
  const [zoom, setZoom] = useState(1)
  const [width, setWidth] = useState(0)
  const [mode, setMode] = useState<Mode>(storedMode)
  const [ratio, setRatio] = useState(1.414) // alto / ancho de la primera página (A4 hasta saberlo)
  const scroller = useRef<HTMLDivElement>(null)
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const sheets = useRef(new Map<number, HTMLDivElement>())
  const fromScroll = useRef(false)
  const pageWidth = Math.min(width - 32, 960) * zoom
  const total = pdf?.numPages ?? 1
  const current = Math.min(page, total)
  const go = (target: number) => {
    const next = Math.max(1, Math.min(target, total))
    setPage(next)
    if (mode === 'scroll') sheets.current.get(next)?.scrollIntoView({ block: 'start' })
  }
  const onRef = useCallback((number: number, element: HTMLDivElement | null) => {
    if (element) sheets.current.set(number, element)
    else sheets.current.delete(number)
  }, [])
  const changeMode = (next: Mode) => {
    localStorage.setItem(MODE_KEY, next)
    setMode(next)
  }

  // Modo continuo: la página actual es la que ocupa el tercio superior de la vista
  const onScroll = () => {
    const element = scroller.current
    if (mode !== 'scroll' || !element) return
    const mark = element.scrollTop + element.clientHeight / 3
    let found = 1
    for (const [number, sheet] of sheets.current) if (sheet.offsetTop <= mark && number > found) found = number
    if (found !== current) {
      fromScroll.current = true
      setPage(found)
    }
  }

  useImperativeHandle(ref, () => ({
    go: (location) => go(Number(location) || 1),
    next: () => go(current + 1),
    prev: () => go(current - 1),
    selection: () => window.getSelection()?.toString().trim() ?? '',
  }))

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!pdf) return
    onPlace({ location: String(current), label: `Página ${current}`, percent: (100 * current) / pdf.numPages })
    if (mode === 'page') scroller.current?.scrollTo({ top: 0 })
    else if (!fromScroll.current) sheets.current.get(current)?.scrollIntoView({ block: 'start' })
    fromScroll.current = false
    // oxlint-disable-next-line react/exhaustive-deps -- onPlace cambia en cada render de la página
  }, [current, pdf])

  // Al pasar a continuo (o cambiar el tamaño), la vista vuelve a la página en la que se estaba
  useEffect(() => {
    if (mode !== 'scroll' || !pdf) return
    const frame = requestAnimationFrame(() => sheets.current.get(current)?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
    // oxlint-disable-next-line react/exhaustive-deps -- solo al cambiar de modo o de tamaño, no al hacer scroll
  }, [mode, pdf, pageWidth])

  return (
    <div className="pt-pdf">
      <div className="pt-pdf-bar">
        <label className="pt-pdf-page">
          <span className="nt-sr-only">Ir a la página</span>
          <input
            key={current}
            className="nt-field-control"
            type="number"
            min={1}
            max={total}
            defaultValue={current}
            onKeyDown={(e) => { if (e.key === 'Enter') go(Number(e.currentTarget.value) || current) }}
            onBlur={(e) => go(Number(e.currentTarget.value) || current)}
          />
          <span className="nt-muted">de {total}</span>
        </label>
        <IconButton icon="minus" label="Reducir" disabled={zoom <= 0.5} onClick={() => setZoom((z) => +(z - 0.1).toFixed(1))} />
        <span className="pt-pdf-zoom nt-muted">{Math.round(zoom * 100)} %</span>
        <IconButton icon="plus" label="Ampliar" disabled={zoom >= 3} onClick={() => setZoom((z) => +(z + 0.1).toFixed(1))} />
        <div className="nt-segmented pt-pdf-mode" role="group" aria-label="Modo de lectura">
          <button type="button" aria-pressed={mode === 'page'} onClick={() => changeMode('page')}>Página a página</button>
          <button type="button" aria-pressed={mode === 'scroll'} onClick={() => changeMode('scroll')}>Continuo</button>
        </div>
      </div>
      <div
        className={`pt-pdf-scroll${mode === 'scroll' ? ' pt-pdf-scroll-continuous' : ''}`}
        ref={(element) => { scroller.current = element; setRoot(element) }}
        onScroll={onScroll}
      >
        <Document
          file={file}
          loading={<p className="pt-loading nt-muted">Abriendo el PDF…</p>}
          error={<p className="pt-loading nt-muted" role="alert">No se pudo abrir el PDF.</p>}
          onLoadSuccess={(document) => {
            setPdf(document)
            document.getPage(1).then((first) => {
              const view = first.getViewport({ scale: 1 })
              setRatio(view.height / view.width)
            }).catch(() => {})
            document.getOutline().then((outline) => flattenOutline(document, (outline ?? []) as OutlineNode[])).then(onToc).catch(() => onToc([]))
          }}
        >
          {width > 0 && mode === 'page' && <Page pageNumber={current} width={pageWidth} loading={null} />}
          {width > 0 && mode === 'scroll' && pdf && Array.from({ length: total }, (_, i) => (
            <LazyPage key={i + 1} number={i + 1} width={pageWidth} height={pageWidth * ratio} root={root} onRef={onRef} />
          ))}
        </Document>
      </div>
    </div>
  )
}
