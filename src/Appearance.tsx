import { useReactFlow } from '@xyflow/react'
import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useClickAway } from './clickAway'
import { t, tk } from './i18n'
import type { Spacing } from './layout'
import type { EdgeLine, Look } from './model'
import { useBoard } from './store'

export const LINES: { id: EdgeLine; label: string }[] = [
  { id: 'elbow', label: tk('Right angles') },
  { id: 'curved', label: tk('Curved') },
]

const COLOURS: { id: Look['colours']; label: string }[] = [
  { id: 'kind', label: tk('By type') },
  { id: 'layers', label: tk('Layers') },
  { id: 'grey', label: tk('Grey') },
]

function LookCheck({ of, label, hint }: { of: Exclude<keyof Look, 'colours'>; label: string; hint?: string }) {
  const on = useBoard((s) => s.look[of])
  return (
    <label className="check">
      <input type="checkbox" checked={on} onChange={() => useBoard.getState().setLook({ [of]: !on })} />
      <span>
        {t(label)}
        {hint && <small>{t(hint)}</small>}
      </span>
    </label>
  )
}

function Tidy({ disabled }: { disabled: boolean }) {
  const { arrange } = useBoard.getState()
  const { fitView } = useReactFlow()
  const tidy = (spacing: Spacing) => {
    arrange(spacing)
    // After the canvas has taken in the new positions.
    setTimeout(() => void fitView({ maxZoom: 1, padding: 48, duration: 250 }), 60)
  }
  return (
    <div className="chips">
      <button type="button" disabled={disabled} onClick={() => tidy('compact')}>{t('Compact')}</button>
      <button type="button" disabled={disabled} onClick={() => tidy('roomy')}>{t('Roomy')}</button>
    </div>
  )
}

/** How the whole board looks, whatever is selected. */
export function Appearance({ onClose }: { onClose: () => void }) {
  const empty = useBoard((s) => s.nodes.length === 0)
  const edges = useBoard((s) => s.edges)
  const colours = useBoard((s) => s.look.colours)
  const { setLines, setLook } = useBoard.getState()
  const panel = useRef<HTMLElement>(null)
  useEffect(() => panel.current?.focus({ preventScroll: true }), [])
  // Its button closes it by itself.
  useClickAway('#appearance, [aria-controls=appearance]', onClose)
  return (
    <section ref={panel} id="appearance" className="appearance nokey" role="dialog" aria-label={t('Board appearance')} tabIndex={-1}>
      <header>
        <h2>{t('Board appearance')}</h2>
        <button type="button" className="icon" aria-label={t('Close')} title={t('Close (Esc)')} onClick={onClose}>
          <X size={15} />
        </button>
      </header>
      <div className="fields">
        <div className="field" role="group" aria-label={t('Layout')}>
          <h3>{t('Layout')}</h3>
          <Tidy disabled={empty} />
          <p className="hint">{t('Tidies the whole board. To line up a few items, select them with Shift and drag.')}</p>
        </div>
        <div className="field" role="group" aria-label={t('Arrows')}>
          <h3>{t('Arrows')}</h3>
          <div className="segmented">
            {LINES.map((l) => (
              <button
                key={l.id}
                type="button"
                disabled={!edges.length}
                aria-pressed={edges.length > 0 && edges.every((e) => e.data?.line === l.id)}
                onClick={() => setLines(l.id)}
              >
                {t(l.label)}
              </button>
            ))}
          </div>
          <LookCheck of="around" label={tk('Go around components')} hint={tk('Instead of passing behind the ones in their way.')} />
        </div>
        <div className="field" role="group" aria-label={t('Show')}>
          <h3>{t('Show')}</h3>
          <LookCheck of="decisions" label={tk('Decisions')} />
          <LookCheck of="columns" label={tk('Columns of the tables')} />
          <LookCheck of="details" label={tk('Details')} hint={tk('The second line of each component, and the descriptions.')} />
        </div>
        <div className="field" role="group" aria-label={t('Colours')}>
          <h3>{t('Colours')}</h3>
          <div className="segmented">
            {COLOURS.map((c) => (
              <button key={c.id} type="button" aria-pressed={colours === c.id} onClick={() => setLook({ colours: c.id })}>
                {t(c.label)}
              </button>
            ))}
          </div>
          <p className="hint">
            {colours === 'kind'
              ? t('Each type has its colour, unless you pick another for a component.')
              : colours === 'layers'
                ? t('Only bronze, silver and gold. The colours you picked come back with “By type”.')
                : t('Components and zones in grey; streaming arrows stay blue. The colours you picked come back with “By type”.')}
          </p>
        </div>
        <div className="field" role="group" aria-label={t('Legend')}>
          <h3>{t('Legend')}</h3>
          <LookCheck of="legend" label={tk('Show the legend')} hint={tk('What the lines and the colours mean. The PNG has it too.')} />
        </div>
        <div className="field" role="group" aria-label={t('Grid')}>
          <h3>{t('Grid')}</h3>
          <LookCheck of="dots" label={tk('Dots in the background')} />
          <LookCheck of="snap" label={tk('Snap to the grid')} />
          <LookCheck of="guides" label={tk('Line up while dragging')} hint={tk('With what is around it. A line shows it.')} />
        </div>
      </div>
    </section>
  )
}
