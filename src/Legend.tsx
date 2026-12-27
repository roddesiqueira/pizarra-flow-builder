import { type FlowMode, legendOf } from './model'
import { useBoard } from './store'

const FLOWS: Record<FlowMode, string> = { batch: 'Batch', stream: 'Streaming', control: 'Control' }

/** What the lines and the colours on the board mean. exporting.ts copies it under the drawing. */
export function Legend() {
  const nodes = useBoard((s) => s.nodes)
  const edges = useBoard((s) => s.edges)
  const colours = useBoard((s) => s.look.colours)
  const legend = legendOf(nodes, edges, colours)
  if (!legend.flows.length && !legend.colours.length) return null
  return (
    <div className="legend-room">
      <div className="legend" role="group" aria-label="Legend">
        {legend.flows.length > 0 && (
          <ul>
            {legend.flows.map((mode) => (
              <li key={mode}>
                <svg width="30" height="10" aria-hidden>
                  <path d="M1 5 H23" className={`legend-line is-${mode}`} />
                  <path d="M22 1 L30 5 L22 9 Z" className={`legend-tip is-${mode}`} />
                </svg>
                {FLOWS[mode]}
              </li>
            ))}
          </ul>
        )}
        {legend.colours.length > 0 && (
          <ul>
            {legend.colours.map((c) => (
              <li key={c.className}>
                <i className={c.className} />
                {c.label}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
