import { ChevronDown, Plus } from 'lucide-react'
import { type DragEvent, useEffect, useRef, useState } from 'react'
import { t } from './i18n'
import { KindIcon } from './icons'
import { type CatalogItem, colourOf, offered, PIPELINE } from './model'
import { startDrag } from './Palette'

/** The six basic components, at hand on the board itself. It stays open while you add several. */
export function PipelineMenu({ onAdd }: { onAdd: (item: CatalogItem) => void }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as globalThis.Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      // While a name is being typed, Escape belongs to that field.
      if (e.key !== 'Escape' || (e.target instanceof Element && e.target.closest('input, textarea, select'))) return
      if (root.current?.contains(document.activeElement)) button.current?.focus()
      setOpen(false)
    }
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', away, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Letting go of an item over the menu cancels, instead of leaving it on the board underneath.
  const notHere = (e: DragEvent) => e.stopPropagation()
  return (
    <div ref={root} className={`pipeline-menu ${open ? 'is-open' : ''}`} onDragOver={notHere} onDrop={notHere}>
      <button ref={button} type="button" className="ghost" aria-expanded={open} aria-controls="pipeline-items" onClick={() => setOpen(!open)}>
        <Plus size={15} aria-hidden /> {t('Pipeline')} <ChevronDown size={14} aria-hidden />
      </button>
      <ul id="pipeline-items" hidden={!open}>
        {PIPELINE.map(offered).map((item, i) => (
          <li key={item.kind}>
            <button type="button" draggable title={t('Add {name}', { name: item.label })} onDragStart={(e) => startDrag(e, item)} onClick={() => onAdd(item)}>
              <span className={`mini ${colourOf(item)}`}>
                <KindIcon kind={item.kind} size={15} />
              </span>
              {item.label}
              <kbd aria-hidden>{i + 1}</kbd>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
