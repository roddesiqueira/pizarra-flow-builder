import { ChevronDown, Download, FilePlus2, FileUp, Search, Trash2 } from 'lucide-react'
import { type DragEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { EXAMPLES } from './examples'
import { exportBackup } from './exporting'
import { language, t, tk } from './i18n'
import { DatabricksMark, KindIcon } from './icons'
import { catalog, type CatalogItem, colourOf, searchCatalog } from './model'
import { useBoard } from './store'

export const DRAG_TYPE = 'application/x-pizarra'

/** What is being dragged. The browser only tells what it is when it is let go of. */
export const dragging: { item: CatalogItem | null } = { item: null }

export function startDrag(e: DragEvent, item: CatalogItem) {
  dragging.item = item
  e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item))
  e.dataTransfer.effectAllowed = 'copy'
}

type Props = { onAdd: (item: CatalogItem) => void; onMessage: (message: string) => void }

function Card({ item, onAdd }: { item: CatalogItem; onAdd: Props['onAdd'] }) {
  return (
    <button
      type="button"
      className="card"
      draggable
      title={t('Add {name}', { name: item.label })}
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
    return Array.isArray(saved) ? saved.filter((title) => typeof title === 'string') : []
  } catch {
    return []
  }
}

function Components({ onAdd }: Pick<Props, 'onAdd'>) {
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const searching = query.trim() !== ''
  const toggle = (title: string) => {
    const next = collapsed.includes(title) ? collapsed.filter((other) => other !== title) : [...collapsed, title]
    setCollapsed(next)
    try {
      localStorage.setItem(COLLAPSED, JSON.stringify(next))
    } catch {
      /* it still applies until the page is closed */
    }
  }
  const groups = searching ? [{ title: tk('Results'), items: searchCatalog(query) }] : catalog()
  return (
    <>
      <label className="search">
        <Search size={15} aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search component')} />
      </label>
      <div className="scroll">
        {groups.map((g) => {
          const open = searching || !collapsed.includes(g.title)
          const name = (
            <>
              {t(g.title)} <span>({g.items.length})</span>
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
              {g.items.length === 0 && <p className="hint">{t('Nothing matches. Add a Box and name it yourself.')}</p>}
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

const ago = (when: number) => {
  const m = Math.round((Date.now() - when) / 60000)
  if (m < 1) return t('just now')
  if (m < 60) return t('{n} min ago', { n: m })
  if (m < 60 * 24) return t('{n} h ago', { n: Math.round(m / 60) })
  return new Date(when).toLocaleDateString(language(), { day: 'numeric', month: 'short', year: 'numeric' })
}

function Boards({ onMessage }: Pick<Props, 'onMessage'>) {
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
      onMessage(err instanceof Error ? err.message : t('That did not work.'))
    }
  }
  /** What is worth keeping in a backup: the ones that are stored, and the open one once something is drawn on it. */
  const some = useBoard((s) => s.boards.length > 0 || s.nodes.length > 0)
  return (
    <>
      <div className="board-actions">
        <button type="button" onClick={() => attempt(newBoard)}>
          <FilePlus2 size={15} /> {t('New board')}
        </button>
        <button type="button" onClick={() => file.current?.click()}>
          <FileUp size={15} /> {t('Import')}
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          multiple
          hidden
          onChange={async (e) => {
            const input = e.currentTarget
            let added = 0
            let same = 0
            let backup = false
            try {
              for (const f of input.files ?? []) {
                const text = await f.text()
                const done = importBoard(text)
                backup ||= done.added + done.same > 1 || done.same > 0
                added += done.added
                same += done.same
              }
              // One board just opens; of a backup it has to be said what came of it.
              if (backup)
                onMessage(
                  [
                    added === 1 ? t('1 board brought back.') : t('{n} boards brought back.', { n: added }),
                    same === 1 ? t('1 was already here.') : same ? t('{n} were already here.', { n: same }) : '',
                  ].filter(Boolean).join(' '),
                )
            } catch (err) {
              onMessage(err instanceof Error ? err.message : t('The file could not be read.'))
            }
            input.value = ''
          }}
        />
      </div>
      <ul ref={list} className="boards scroll" tabIndex={-1} aria-label={t('Boards')}>
        {boards.length === 0 && <li className="hint">{t('Boards appear here once you draw something.')}</li>}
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
                <span>{t('Delete for good?')}</span>
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    setConfirming(null)
                    deleteBoard(b.id)
                    list.current?.focus()
                  }}
                >
                  {t('Delete')}
                </button>
                <button type="button" autoFocus onClick={() => keep(b.id)}>
                  {t('Keep')}
                </button>
              </div>
            ) : (
              <>
                <button type="button" className="open" onClick={() => attempt(() => openBoard(b.id))}>
                  <strong>{(b.id === current ? currentName : b.name) || t('Untitled board')}</strong>
                  <span>
                    {b.count === 1 ? t('1 item') : t('{n} items', { n: b.count })}{b.stages ? ` · ${t('{n} stages', { n: b.stages })}` : ''} · {ago(b.updatedAt)}
                  </span>
                </button>
                <button type="button" className="bin" data-bin={b.id} aria-label={t('Delete {name}', { name: b.name })} onClick={() => setConfirming(b.id)}>
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="backup">
        <button type="button" disabled={!some} title={t('One file with every board, to keep outside the browser. Import it to bring them back.')} onClick={() => attempt(exportBackup)}>
          <Download size={14} aria-hidden /> {t('Back up all boards')}
        </button>
      </div>
      <div className="examples" role="group" aria-label={t('Start from a template')}>
        <h3>{t('Start from a template')}</h3>
        {EXAMPLES.map((e) => (
          <button key={e.name} type="button" className="example" onClick={() => attempt(() => importBoard(e.json))}>
            {t(e.name)}
          </button>
        ))}
      </div>
    </>
  )
}

export function Palette({ onAdd, onMessage }: Props) {
  const [tab, setTab] = useState<'components' | 'boards'>('components')
  return (
    <aside className="palette" aria-label={t('Components and boards')}>
      <div className="tabs" role="tablist">
        {(['components', 'boards'] as const).map((which) => (
          <button key={which} type="button" role="tab" aria-selected={tab === which} onClick={() => setTab(which)}>
            {which === 'components' ? t('Components') : t('Boards')}
          </button>
        ))}
      </div>
      {tab === 'components' ? <Components onAdd={onAdd} /> : <Boards onMessage={onMessage} />}
    </aside>
  )
}
