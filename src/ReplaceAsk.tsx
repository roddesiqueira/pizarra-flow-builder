import { useLayoutEffect, useRef, useState } from 'react'
import { useClickAway } from './clickAway'
import { t } from './i18n'
import type { CatalogItem } from './model'
import { useBoard } from './store'

/** An item let go of over a component, with where that was and where the component and the canvas are, on the screen. */
export type Asked = { id: string; item: CatalogItem; drop: { x: number; y: number }; node: DOMRect; canvas: DOMRect }

type Props = { asked: Asked; onReplace: () => void; onAdd: () => void; onClose: () => void }

const WIDTH = 264
const GAP = 12
const within = (n: number, from: number, to: number) => Math.max(from, Math.min(n, to))

/** Asks what to do with it, next to the component and always inside the canvas. */
export function ReplaceAsk({ asked, onReplace, onAdd, onClose }: Props) {
  const { node, canvas } = asked
  const name = useBoard((s) => s.nodes.find((n) => n.id === asked.id)?.data.label.split('\n')[0])
  const root = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(120)
  useLayoutEffect(() => setHeight(root.current!.offsetHeight), [])
  useClickAway('.replace-ask', onClose)
  const below = node.bottom + GAP
  const above = node.top - GAP - height
  const top = below + height + 8 > canvas.bottom && above >= canvas.top + 8 ? above : below
  return (
    <div
      ref={root}
      // Focusable, so a click on its text does not leave the keyboard to the board behind.
      tabIndex={-1}
      className="replace-ask nokey"
      role="dialog"
      aria-labelledby="replace-title"
      aria-describedby="replace-what"
      style={{
        width: WIDTH,
        left: within(node.left + (node.width - WIDTH) / 2, canvas.left + 8, canvas.right - WIDTH - 8),
        top: within(top, canvas.top + 8, canvas.bottom - height - 8),
      }}
    >
      <strong id="replace-title">
        {t('Replace {old} with {new}?', { old: name ? `“${name}”` : t('this component'), new: asked.item.label })}
      </strong>
      <p id="replace-what">{t('It keeps its arrows, text and decisions.')}</p>
      <div>
        <button type="button" className="primary" autoFocus onClick={onReplace}>
          {t('Replace')}
        </button>
        <button type="button" className="ghost" onClick={onAdd}>
          {t('Add separately')}
        </button>
      </div>
    </div>
  )
}
