import { Search } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { t } from './i18n'
import { DatabricksMark, KindIcon } from './icons'
import { type CatalogItem, colourOf, KIND_NAMES, searchCatalog } from './model'
import { alternatives, differs } from './replace'
import { useBoard } from './store'

export type QuickAddAt = { x: number; y: number; connect?: { from: string; as: 'source' | 'target'; side?: string | null }; /** The component to replace, instead of adding one. */ replace?: string }

type Props = { at: QuickAddAt; onPick: (item: CatalogItem) => void; onClose: () => void }

const WIDTH = 260
const HEIGHT = 340

export function QuickAdd({ at, onPick, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const root = useRef<HTMLDivElement>(null)
  // Zones have no ports, so they are no answer to a dangling arrow.
  const node = useBoard((s) => s.nodes.find((n) => n.id === at.replace))
  const groups = useMemo(() => (node ? alternatives(node) : []), [node])
  const items = !node
    ? searchCatalog(query).filter((i) => !at.connect || i.kind !== 'zone')
    : query.trim() ? searchCatalog(query).filter((i) => differs(node.data, i)) : groups.flatMap((g) => g.items)
  const titleOf = (i: CatalogItem) => (query.trim() ? undefined : groups.find((g) => g.items[0] === i)?.title)
  const what = node ? t('Replace {name} with', { name: node.data.label.split('\n')[0] || t('this component') }) : ''

  useEffect(() => {
    list.current?.querySelectorAll('button')[index]?.scrollIntoView({ block: 'nearest' })
  }, [index])
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as globalThis.Node)) onClose()
    }
    window.addEventListener('pointerdown', away, true)
    return () => window.removeEventListener('pointerdown', away, true)
  }, [onClose])

  return (
    <div
      ref={root}
      // Focusable and out of the keys of the board: Backspace must not delete the component behind it.
      tabIndex={-1}
      className="quick-add nokey"
      role="dialog"
      aria-label={what || t('Add to board')}
      style={{
        width: WIDTH,
        maxHeight: HEIGHT,
        left: Math.max(8, Math.min(at.x, window.innerWidth - WIDTH - 8)),
        top: Math.max(8, Math.min(at.y, window.innerHeight - HEIGHT - 8)),
      }}
    >
      <label className="search">
        <Search size={15} aria-hidden />
        <input
          autoFocus
          value={query}
          placeholder={what ? `${what}…` : at.connect ? t('Connect to…') : t('Add…')}
          onChange={(e) => {
            setQuery(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Escape') onClose()
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const step = e.key === 'ArrowDown' ? 1 : -1
              if (items.length) setIndex((index + step + items.length) % items.length)
            }
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              const item = items[index] ?? (!node && query.trim() ? { kind: 'box' as const, label: query.trim() } : undefined)
              if (item) onPick(item)
            }
          }}
        />
      </label>
      <ul ref={list}>
        {items.map((i, n) => (
          <Fragment key={i.label}>
          {titleOf(i) && <li className="quick-title">{t(titleOf(i)!)}</li>}
          <li>
            <button type="button" className={n === index ? 'is-active' : ''} onPointerMove={() => setIndex(n)} onClick={() => onPick(i)}>
              <span className={`mini ${colourOf(i)}`}>
                <KindIcon kind={i.kind} icon={i.icon} size={15} />
              </span>
              {i.label}
              {i.databricks && (
                <span className="mark">
                  <DatabricksMark size={12} />
                </span>
              )}
              <small>{t(KIND_NAMES[i.kind]).toLowerCase()}</small>
            </button>
          </li>
          </Fragment>
        ))}
        {!items.length && (node ? <li className="hint">{t('Nothing to replace it with by that name.')}</li> : <li className="hint" onMouseDown={(e) => e.preventDefault()}>{t('Press Enter to add a box called “{name}”.', { name: query.trim() })}</li>)}
      </ul>
    </div>
  )
}
