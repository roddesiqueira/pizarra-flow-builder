import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { t, tk } from './i18n'

export type PanelSide = 'left' | 'right' | 'bottom'

const KEY = 'pizarra:panels'
const MIN: Record<PanelSide, number> = { left: 180, right: 220, bottom: 120 }
const NAME: Record<PanelSide, string> = { left: tk('Left panel'), right: tk('Right panel'), bottom: tk('Practice panel') }
/** Same limits as the grid in styles.css: what the toolbar needs, and a strip of canvas above the bottom panel. */
const MAIN_MIN = 540
const ABOVE_BOTTOM = 264

type Sizes = Partial<Record<PanelSide, number>>

function readSizes(): Sizes {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown> | null
    const sizes: Sizes = {}
    for (const side of ['left', 'right', 'bottom'] as const) {
      const v = saved?.[side]
      if (typeof v === 'number' && Number.isFinite(v)) sizes[side] = Math.max(MIN[side], v)
    }
    return sizes
  } catch {
    return {}
  }
}

const sizes = readSizes()

/** The styles read the size from here, so dragging does not redraw the board. Without a size they use their own. */
function apply(side: PanelSide) {
  const size = sizes[side]
  if (size === undefined) document.documentElement.style.removeProperty(`--${side}`)
  else document.documentElement.style.setProperty(`--${side}`, `${size}px`)
}
for (const side of ['left', 'right', 'bottom'] as const) apply(side)

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(sizes))
  } catch {
    /* it still applies until the page is closed */
  }
}

const PANEL: Record<PanelSide, string> = { left: '.palette', right: '.inspector', bottom: '.practice' }

function measure(side: PanelSide) {
  const r = document.querySelector(PANEL[side])?.getBoundingClientRect()
  return Math.round((side === 'bottom' ? r?.height : r?.width) ?? 0)
}

function limit(side: PanelSide) {
  const room =
    side === 'bottom'
      ? window.innerHeight - ABOVE_BOTTOM
      : window.innerWidth - measure(side === 'left' ? 'right' : 'left') - Math.min(MAIN_MIN, window.innerWidth - MIN.left - MIN.right)
  return Math.max(MIN[side], Math.round(room))
}

/** The edge of a panel: drag it, or focus it and use the arrows. Double-click goes back to the usual size. */
export function Splitter({ side }: { side: PanelSide }) {
  const [size, setSize] = useState(0)
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ at: number; size: number } | null>(null)
  const vertical = side !== 'bottom'

  useEffect(() => {
    const read = () => setSize(measure(side))
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [side])

  const resize = (to: number) => {
    sizes[side] = Math.min(limit(side), Math.max(MIN[side], Math.round(to)))
    apply(side)
    setSize(sizes[side])
  }
  const position = (e: PointerEvent) => (vertical ? e.clientX : e.clientY)
  const finish = () => {
    if (!start.current) return
    start.current = null
    setDragging(false)
    save()
  }

  return (
    <div
      className={`splitter splitter-${side} ${dragging ? 'is-dragging' : ''}`}
      role="separator"
      tabIndex={0}
      aria-label={t('Resize: {panel}', { panel: t(NAME[side]) })}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-valuenow={size}
      aria-valuemin={MIN[side]}
      aria-valuemax={Math.max(size, limit(side))}
      title={t('Drag to resize. Double-click to reset.')}
      // The keyboard stays where it was, and no text gets selected on the way.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = { at: position(e), size: measure(side) }
        setDragging(true)
      }}
      onPointerMove={(e) => {
        if (!start.current) return
        const moved = position(e) - start.current.at
        if (moved || sizes[side] !== undefined) resize(start.current.size + (side === 'left' ? moved : -moved))
      }}
      onPointerUp={finish}
      onLostPointerCapture={finish}
      onDoubleClick={() => {
        delete sizes[side]
        apply(side)
        save()
        setSize(measure(side))
      }}
      onKeyDown={(e) => {
        const grow = { left: 'ArrowRight', right: 'ArrowLeft', bottom: 'ArrowUp' }[side]
        const shrink = { left: 'ArrowLeft', right: 'ArrowRight', bottom: 'ArrowDown' }[side]
        if (e.key !== grow && e.key !== shrink) return
        e.preventDefault()
        resize(measure(side) + (e.key === grow ? 16 : -16))
        save()
      }}
    />
  )
}
