import { CopyPlus, Trash2 } from 'lucide-react'
import { type KeyboardEvent, type MouseEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { t } from './i18n'
import { InlineText } from './InlineText'
import { keys } from './keys'
import { useBoard } from './store'

/** The versions of the design, to go from one to another. While presenting they can only be opened. */
export function Stages({ presenting }: { presenting: boolean }) {
  const stages = useBoard((s) => s.stages)
  const empty = useBoard((s) => s.nodes.length === 0)
  const { addStage, openStage, renameStage, removeStage } = useBoard.getState()
  const [renaming, setRenaming] = useState<string | null>(null)
  const name = useRef<HTMLSpanElement>(null)
  if (presenting ? !stages.length : !stages.length && empty) return null
  return (
    <div className="stages" role="group" aria-label={t('Stages of the design')}>
      {stages.map((s) => {
        const open = !s.content
        return open && !presenting ? (
          <div key={s.id} className="stage is-open" aria-current="true">
            <span
              ref={name}
              className="stage-rename"
              title={renaming === s.id ? undefined : t('Double-click to rename')}
              {...(renaming !== s.id && {
                role: 'button',
                tabIndex: 0,
                'aria-label': t('Rename {name}', { name: s.name }),
                onKeyDown: (e: KeyboardEvent) => {
                  if (![' ', 'Enter', 'F2'].includes(e.key)) return
                  e.preventDefault()
                  // The same keys rename what is selected on the board.
                  e.stopPropagation()
                  setRenaming(s.id)
                },
                // Screen readers send a click with no mouse behind it.
                onClick: (e: MouseEvent) => {
                  if (e.detail === 0) setRenaming(s.id)
                },
              })}
            >
              <InlineText
                value={s.name}
                editing={renaming === s.id}
                placeholder={t('Name')}
                className="stage-name"
                onStart={() => setRenaming(s.id)}
                onDone={(v) => {
                  // Closed from the keyboard, which then stays here; after a click elsewhere it does not.
                  const typed = document.activeElement?.matches('input.stage-name')
                  flushSync(() => setRenaming(null))
                  if (v !== null) renameStage(s.id, v)
                  if (typed) name.current?.focus()
                }}
              />
            </span>
            <button type="button" aria-label={t('Delete {name}', { name: s.name })} title={keys(t('Delete this stage (⌘Z brings it back)'))} onClick={() => removeStage(s.id)}>
              <Trash2 size={13} />
            </button>
          </div>
        ) : (
          <button key={s.id} type="button" className={`stage ${open ? 'is-open' : ''}`} aria-current={open || undefined} onClick={() => openStage(s.id)}>
            {s.name}
          </button>
        )
      })}
      {!presenting && (
        <button type="button" className="stage-add" title={t('Go on with a copy, and keep this version as it is')} onClick={addStage}>
          <CopyPlus size={14} aria-hidden /> {t('New stage')}
        </button>
      )}
    </div>
  )
}
