import { ChevronDown, FilePlus2, FileUp, Search, Trash2 } from 'lucide-react'
import { type DragEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { EXAMPLES } from './examples'
import { DatabricksMark, KindIcon } from './icons'
import { CATALOG, type CatalogItem, colourOf, searchCatalog } from './model'
import { useBoard } from './store'

export const DRAG_TYPE = 'application/x-pizarra'

/** What is being dragged. The browser only tells what it is when it is let go of. */
export const dragging: { item: CatalogItem | null } = { item: null }

export function startDrag(e: DragEvent, item: CatalogItem) {
  dragging.item = item
  e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item))
  e.dataTransfer.effectAllowed = 'copy'
}

type Props = { onAdd: (item: CatalogItem) => void; onError: (message: string) => void }

function Card({ item, onAdd }: { item: CatalogItem; onAdd: Props['onAdd'] }) {
  return (
    <button
      type="button"
      className="card"
      draggable
      title={`Add ${item.label}`}
      onDragStart={(e) => startDrag(e, item)}
      onClick={() => onAdd(item)}
    >
      <span className={`card-icon ${colourOf(item)}`}>
        <KindIcon kind={item.kind} icon={item.icon} size={24} />
        {item.databricks && (
          <span className="mark">
            <DatabricksMark size={12} />
          </span>
        )}
      </span>
      <span className="card-label">{item.label}</span>
    </button>
  )
}

const COLLAPSED = 'pizarra:collapsed'

function readCollapsed(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(COLLAPSED) ?? '[]')
    return Array.isArray(saved) ? saved.filter((t) => typeof t === 'string') : []
  } catch {
    return []
  }
}

function Components({ onAdd }: Pick<Props, 'onAdd'>) {
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const searching = query.trim() !== ''
  const toggle = (title: string) => {
    const next = collapsed.includes(title) ? collapsed.filter((t) => t !== title) : [...collapsed, title]
    setCollapsed(next)
    try {
      localStorage.setItem(COLLAPSED, JSON.stringify(next))
    } catch {
      /* it still applies until the page is closed */
    }
  }
  const groups = searching ? [{ title: 'Results', items: searchCatalog(query) }] : CATALOG
  return (
    <>
      <label className="search">
        <Search size={15} aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search component" />
      </label>
      <div className="scroll">
        {groups.map((g) => {
          const open = searching || !collapsed.includes(g.title)
          const name = (
            <>
              {g.title} <span>({g.items.length})</span>
            </>
          )
          return (
            <section key={g.title} className={`group ${open ? 'is-open' : ''}`}>
              <h2>
                {searching ? (
                  name
                ) : (
                  <button type="button" aria-expanded={open} onClick={() => toggle(g.title)}>
                    {name}
                    <ChevronDown size={14} aria-hidden />
                  </button>
                )}
              </h2>
              {g.items.length === 0 && <p className="hint">Nothing matches. Add a Box and name it yourself.</p>}
              {open && (
                <div className="cards">
                  {g.items.map((i) => (
                    <Card key={i.label} item={i} onAdd={onAdd} />
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`
  return new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })
}

function Boards({ onError }: Pick<Props, 'onError'>) {
  const boards = useBoard((s) => s.boards)
  const current = useBoard((s) => s.boardId)
  const currentName = useBoard((s) => s.name)
  const [confirming, setConfirming] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  /** Goes back to the bin that asked, so the keyboard does not lose its place. */
  const keep = (id: string) => {
    flushSync(() => setConfirming(null))
    list.current?.querySelector<HTMLElement>(`[data-bin="${CSS.escape(id)}"]`)?.focus()
  }
  const { newBoard, openBoard, deleteBoard, importBoard } = useBoard.getState()
  const attempt = (action: () => void) => {
    try {
      action()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'That did not work.')
    }
  }
  return (
    <>
      <div className="board-actions">
        <button type="button" onClick={() => attempt(newBoard)}>
          <FilePlus2 size={15} /> New board
        </button>
        <button type="button" onClick={() => file.current?.click()}>
          <FileUp size={15} /> Import
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const input = e.currentTarget
            const f = input.files?.[0]
            if (!f) return
            try {
              importBoard(await f.text())
            } catch (err) {
              onError(err instanceof Error ? err.message : 'The file could not be read.')
            }
            input.value = ''
          }}
        />
      </div>
      <ul ref={list} className="boards scroll" tabIndex={-1} aria-label="Boards">
        {boards.length === 0 && <li className="hint">Boards appear here once you draw something.</li>}
        {boards.map((b) => (
          <li key={b.id} className={b.id === current ? 'is-current' : ''}>
            {confirming === b.id ? (
              <div
                className="confirm"
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') return
                  e.stopPropagation()
                  keep(b.id)
                }}
              >
                <span>Delete for good?</span>
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    setConfirming(null)
                    deleteBoard(b.id)
                    list.current?.focus()
                  }}
                >
                  Delete
                </button>
                <button type="button" autoFocus onClick={() => keep(b.id)}>
                  Keep
                </button>
              </div>
            ) : (
              <>
                <button type="button" className="open" onClick={() => attempt(() => openBoard(b.id))}>
                  <strong>{(b.id === current ? currentName : b.name) || 'Untitled board'}</strong>
                  <span>
                    {b.count} item{b.count === 1 ? '' : 's'}{b.stages ? ` · ${b.stages} stages` : ''} · {ago(b.updatedAt)}
                  </span>
                </button>
                <button type="button" className="bin" data-bin={b.id} aria-label={`Delete ${b.name}`} onClick={() => setConfirming(b.id)}>
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="examples" role="group" aria-label="Start from a template">
        <h3>Start from a template</h3>
        {EXAMPLES.map((e) => (
          <button key={e.name} type="button" className="example" onClick={() => attempt(() => importBoard(e.json))}>
            {e.name}
          </button>
        ))}
      </div>
    </>
  )
}

export function Palette({ onAdd, onError }: Props) {
  const [tab, setTab] = useState<'components' | 'boards'>('components')
  return (
    <aside className="palette" aria-label="Components and boards">
      <div className="tabs" role="tablist">
        {(['components', 'boards'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t === 'components' ? 'Components' : 'Boards'}
          </button>
        ))}
      </div>
      {tab === 'components' ? <Components onAdd={onAdd} /> : <Boards onError={onError} />}
    </aside>
  )
}
