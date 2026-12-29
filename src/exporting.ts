import { boardMarkdown } from './document'
import { t } from './i18n'
import { type BoardNode, rectOf } from './model'
import { markExported, toBackup, toBoard, useBoard } from './store'

const fileName = (name: string) =>
  name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase() || t('board')

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function exportJson() {
  const board = toBoard(useBoard.getState())
  download(new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' }), `${fileName(board.name)}.json`)
  markExported()
}

/** The design as a document: what there is, what was decided and what the checklist still misses. */
export function exportMarkdown() {
  const board = toBoard(useBoard.getState())
  const stage = board.stages.find((s) => !s.content)?.name ?? ''
  download(new Blob([boardMarkdown(board)], { type: 'text/markdown;charset=utf-8' }), `${fileName(`${board.name} ${stage}`)}.md`)
}

/** Every board in one file, to keep somewhere safer than the browser. */
export function exportBackup() {
  const backup = toBackup(useBoard.getState())
  const day = new Date(backup.exportedAt).toLocaleDateString('sv')
  download(new Blob([JSON.stringify(backup)], { type: 'application/json' }), `pizarra-backup-${day}.json`)
  markExported()
}

const MARGIN = 48
const MAX_SIDE = 8000

export async function renderPng(): Promise<Blob> {
  const { nodes } = useBoard.getState()
  if (!nodes.length) throw new Error(t('The board is empty: there is nothing to export yet.'))
  const viewport = document.querySelector<HTMLElement>('.react-flow__viewport')
  if (!viewport) throw new Error(t('The canvas is not ready yet.'))
  const rects = [...nodes.map(rectOf), ...arrowLabels(viewport), ...arrowPaths(viewport)]
  const left = Math.min(...rects.map((r) => r.x))
  const top = Math.min(...rects.map((r) => r.y))
  let right = Math.max(...rects.map((r) => r.x + r.width))
  let bottom = Math.max(...rects.map((r) => r.y + r.height), ...hangingBottoms(nodes))
  // On screen it stays in a corner; in the picture it goes in a row under the drawing.
  const legend = document.querySelector('.legend')?.cloneNode(true) as HTMLElement | undefined
  if (legend) {
    legend.classList.add('is-printed')
    legend.style.left = `${left}px`
    legend.style.top = `${bottom + 28}px`
    viewport.append(legend)
    right = Math.max(right, left + legend.offsetWidth)
    bottom += 28 + legend.offsetHeight
  }
  const width = Math.ceil((right - left) + MARGIN * 2)
  const height = Math.ceil((bottom - top) + MARGIN * 2)
  // Only needed here, and the heaviest part of the app: it is fetched the first time a picture is asked for.
  const [{ toBlob }] = await Promise.all([import('html-to-image'), document.fonts.ready])
  const blob = await toBlob(viewport, {
    backgroundColor: '#f6f7f9',
    width,
    height,
    pixelRatio: Math.min(2, MAX_SIDE / Math.max(width, height)),
    style: { width: `${width}px`, height: `${height}px`, transform: `translate(${MARGIN - left}px, ${MARGIN - top}px) scale(1)` },
    filter: (el) =>
      !(el instanceof Element) ||
      !['react-flow__resize-control', 'react-flow__node-toolbar', 'react-flow__handle', 'is-empty'].some((c) =>
        el.classList.contains(c),
      ),
  }).finally(() => legend?.remove())
  if (!blob) throw new Error(t('The browser could not draw the image.'))
  return blob
}

/** What is written on the arrows can stick out above, below or beside the components. */
function arrowLabels(viewport: HTMLElement) {
  const zoom = new DOMMatrixReadOnly(getComputedStyle(viewport).transform).a
  const origin = viewport.getBoundingClientRect()
  return [...viewport.querySelectorAll('.edge-label')].map((el) => {
    const r = el.getBoundingClientRect()
    return { x: (r.x - origin.x) / zoom, y: (r.y - origin.y) / zoom, width: r.width / zoom, height: r.height / zoom }
  })
}

/** An arrow that leaves downwards or upwards can bend outside the components it joins. */
const arrowPaths = (viewport: HTMLElement) =>
  [...viewport.querySelectorAll<SVGPathElement>('.react-flow__edge-path')].map((p) => p.getBBox())

/** Decisions hang below a box, and a long description can spill out of its zone. */
function hangingBottoms(nodes: BoardNode[]): number[] {
  return nodes.flatMap((n) => {
    const node = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(n.id)}"]`)
    const list = node?.querySelector<HTMLElement>('.box-decisions')
    if (list) return [n.position.y + rectOf(n).height + list.offsetHeight]
    const zone = node?.querySelector<HTMLElement>('.zone')
    return zone ? [n.position.y + zone.scrollHeight] : []
  })
}

export async function exportPng() {
  const { nodes, edges, name, stages } = useBoard.getState()
  const stage = stages.find((s) => !s.content)?.name ?? ''
  const selected = [...nodes, ...edges].filter((n) => n.selected).map((n) => n.id)
  // What was dimmed comes back at once, or it would be drawn half faded.
  document.body.classList.add('is-still')
  useBoard.getState().select([])
  // Two frames: one for React to drop the selection outline, one for the browser to paint it.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  try {
    download(await renderPng(), `${fileName(`${name} ${stage}`)}.png`)
  } finally {
    document.body.classList.remove('is-still')
    useBoard.getState().select(selected)
  }
}
