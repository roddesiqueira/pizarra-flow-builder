import { ViewportPortal } from '@xyflow/react'
import { useBoard } from './store'

/** The lines that show what a dragged component is in line with. */
export function GuideLines() {
  const guides = useBoard((s) => s.guides)
  if (!guides.length) return null
  return (
    <ViewportPortal>
      <svg className="guides" aria-hidden>
        {guides.map((g) =>
          g.axis === 'x' ? (
            <line key="x" x1={g.at} x2={g.at} y1={g.from - 12} y2={g.to + 12} />
          ) : (
            <line key="y" y1={g.at} y2={g.at} x1={g.from - 12} x2={g.to + 12} />
          ),
        )}
      </svg>
    </ViewportPortal>
  )
}
