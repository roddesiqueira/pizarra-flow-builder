import { useReactFlow } from '@xyflow/react'
import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useClickAway } from './clickAway'
import type { Spacing } from './layout'
import type { EdgeLine, Look } from './model'
import { useBoard } from './store'

export const LINES: { id: EdgeLine; label: string }[] = [
  { id: 'elbow', label: 'Right angles' },
  { id: 'curved', label: 'Curved' },
]

const COLOURS: { id: Look['colours']; label: string }[] = [
  { id: 'kind', label: 'By type' },
  { id: 'layers', label: 'Layers' },
  { id: 'grey', label: 'Grey' },
]

function LookCheck({ of, label, hint }: { of: Exclude<keyof Look, 'colours'>; label: string; hint?: string }) {
  const on = useBoard((s) => s.look[of])
  return (
    <label className="check">
      <input type="checkbox" checked={on} onChange={() => useBoard.getState().setLook({ [of]: !on })} />
      <span>
        {label}
        {hint && <small>{hint}</small>}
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
      <button type="button" disabled={disabled} onClick={() => tidy('compact')}>Compact</button>
      <button type="button" disabled={disabled} onClick={() => tidy('roomy')}>Roomy</button>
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
    <section ref={panel} id="appearance" className="appearance nokey" role="dialog" aria-label="Board appearance" tabIndex={-1}>
      <header>
        <h2>Board appearance</h2>
        <button type="button" className="icon" aria-label="Close" title="Close (Esc)" onClick={onClose}>
          <X size={15} />
        </button>
      </header>
      <div className="fields">
        <div className="field" role="group" aria-label="Layout">
          <h3>Layout</h3>
          <Tidy disabled={empty} />
          <p className="hint">Tidies the whole board. To line up a few items, select them with Shift and drag.</p>
        </div>
        <div className="field" role="group" aria-label="Arrows">
          <h3>Arrows</h3>
          <div className="segmented">
            {LINES.map((l) => (
              <button
                key={l.id}
                type="button"
                disabled={!edges.length}
                aria-pressed={edges.length > 0 && edges.every((e) => e.data?.line === l.id)}
                onClick={() => setLines(l.id)}
              >
                {l.label}
              </button>
            ))}
          </div>
          <LookCheck of="around" label="Go around components" hint="Instead of passing behind the ones in their way." />
        </div>
        <div className="field" role="group" aria-label="Show">
          <h3>Show</h3>
          <LookCheck of="decisions" label="Decisions" />
          <LookCheck of="columns" label="Columns of the tables" />
          <LookCheck of="details" label="Details" hint="The second line of each component, and the descriptions." />
        </div>
        <div className="field" role="group" aria-label="Colours">
          <h3>Colours</h3>
          <div className="segmented">
            {COLOURS.map((c) => (
              <button key={c.id} type="button" aria-pressed={colours === c.id} onClick={() => setLook({ colours: c.id })}>
                {c.label}
              </button>
            ))}
          </div>
          <p className="hint">
            {colours === 'kind'
              ? 'Each type has its colour, unless you pick another for a component.'
              : colours === 'layers'
                ? 'Only bronze, silver and gold. The colours you picked come back with “By type”.'
                : 'Components and zones in grey; streaming arrows stay blue. The colours you picked come back with “By type”.'}
          </p>
        </div>
        <div className="field" role="group" aria-label="Legend">
          <h3>Legend</h3>
          <LookCheck of="legend" label="Show the legend" hint="What the lines and the colours mean. The PNG has it too." />
        </div>
        <div className="field" role="group" aria-label="Grid">
          <h3>Grid</h3>
          <LookCheck of="dots" label="Dots in the background" />
          <LookCheck of="snap" label="Snap to the grid" />
          <LookCheck of="guides" label="Line up while dragging" hint="With what is around it. A line shows it." />
        </div>
      </div>
    </section>
  )
}
