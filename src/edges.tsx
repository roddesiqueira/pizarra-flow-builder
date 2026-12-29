import { BaseEdge, EdgeLabelRenderer, type EdgeProps, type InternalNode, Position, useInternalNode, useInternalNodes } from '@xyflow/react'
import { createContext, type ReactNode, useContext, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { t } from './i18n'
import { InlineText } from './InlineText'
import type { Rect } from './elbow'
import { labelSize } from './layout'
import { type BoardEdge, type BoardNode, hasAspect } from './model'
import { Decisions } from './nodes'
import { type Arrow, route, routeAll } from './route'
import { useBoard } from './store'
import type { Lit } from './walk'

/** The whole card, with the decisions that hang below a box: its lower port is under them. */
function cardOf(n: InternalNode<BoardNode> | undefined) {
  if (!n) return null
  const low = n.internals.handleBounds?.source?.find((h) => h.id === 'bottom')
  const height = Math.max(n.measured.height ?? 0, low ? low.y + low.height / 2 : 0)
  return { ...n.internals.positionAbsolute, width: n.measured.width ?? 0, height }
}

/** Where an arrow ends, as the library works it out. */
function portOf(n: InternalNode<BoardNode>, side: string | null | undefined) {
  const port = n.internals.handleBounds?.source?.find((h) => h.id === side)
  if (!port) return null
  const x = n.internals.positionAbsolute.x + port.x
  const y = n.internals.positionAbsolute.y + port.y
  const { position, width, height } = port
  return {
    x: position === Position.Left ? x : position === Position.Right ? x + width : x + width / 2,
    y: position === Position.Top ? y : position === Position.Bottom ? y + height : y + height / 2,
    position,
  }
}

/** What stands out, so that what is written on the other arrows is dimmed with them. */
export const LitContext = createContext<Lit | null>(null)

const Ways = createContext<ReturnType<typeof routeAll>>(new Map())

/** Works out all the arrows together, because each one has to know what is in its way and where the others go. */
export function ArrowWays({ children }: { children: ReactNode }) {
  const around = useBoard((s) => s.look.around)
  const edges = useBoard((s) => s.edges)
  const ids = useBoard(useShallow((s) => (s.look.around ? s.nodes.filter((n) => n.type !== 'zone').map((n) => n.id) : [])))
  const nodes = useInternalNodes<BoardNode>(ids)
  // As text, so that what moves nothing, such as selecting or writing, does not work them out again.
  const drawn = useMemo(() => {
    if (!around) return ''
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const cards = new Map<string, Rect>()
    for (const n of nodes) {
      const card = cardOf(n)
      if (card?.width) cards.set(n.id, card)
    }
    const arrows = edges.flatMap((e): Arrow[] => {
      const [source, target] = [byId.get(e.source), byId.get(e.target)]
      const from = source && portOf(source, e.sourceHandle)
      const to = target && portOf(target, e.targetHandle)
      if (!from || !to) return []
      const ends = { sourceX: from.x, sourceY: from.y, sourcePosition: from.position, targetX: to.x, targetY: to.y, targetPosition: to.position }
      return [{ id: e.id, ends, line: e.data?.line ?? 'elbow', source: e.source, target: e.target, label: labelSize(e) }]
    })
    return JSON.stringify([arrows, [...cards]])
  }, [around, edges, nodes])
  const ways = useMemo(() => {
    if (!drawn) return new Map()
    const [arrows, cards] = JSON.parse(drawn) as [Arrow[], [string, Rect][]]
    return routeAll(arrows, new Map(cards))
  }, [drawn])
  return <Ways value={ways}>{children}</Ways>
}

function FlowEdge(p: EdgeProps<BoardEdge>) {
  const editing = useBoard((s) => s.editing === p.id)
  const { setEditing, patchEdge } = useBoard.getState()
  const source = cardOf(useInternalNode<BoardNode>(p.source))
  const target = cardOf(useInternalNode<BoardNode>(p.target))
  const way = useContext(Ways).get(p.id)
  const lit = useContext(LitContext)
  const [path, x, y] = way ?? route(p, p.data?.line, source && target ? { source, target } : undefined)
  const label = p.data?.label ?? ''
  const mode = p.data?.mode ?? 'batch'
  const aspects = p.data?.aspects ?? {}
  const decided = useBoard((s) => s.look.decisions) && Object.values(aspects).some(hasAspect)
  return (
    <>
      <BaseEdge
        id={p.id}
        path={path}
        className={`flow flow-${mode} ${p.selected ? 'is-selected' : ''}`}
        markerEnd={`url(#arrow-${p.selected ? 'selected' : mode})`}
        interactionWidth={22}
      />
      {(label || editing || decided) && (
        <EdgeLabelRenderer>
          <div
            className={`edge-label nopan ${lit && !lit.edges.has(p.id) ? 'is-dim' : ''}`}
            data-edge={p.id}
            style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
          >
            {(label || editing) && (
              <InlineText
                value={label}
                editing={editing}
                placeholder={t('Label')}
                className="edge-text"
                onStart={() => setEditing(p.id)}
                onDone={(v) => {
                  if (useBoard.getState().editing === p.id) setEditing(null)
                  if (v !== null && v.trim() !== label) patchEdge(p.id, { label: v.trim() })
                }}
              />
            )}
            <Decisions aspects={aspects} />
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

export const edgeTypes = { flow: FlowEdge }

const MARKERS = { batch: '#5f7281', stream: '#2272b4', control: '#5f7281', selected: '#2272b4' }

export function ArrowMarkers() {
  return (
    <svg className="markers" aria-hidden>
      <defs>
        {Object.entries(MARKERS).map(([id, fill]) => (
          <marker key={id} id={`arrow-${id}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7"
            markerUnits="userSpaceOnUse" orient="auto-start-reverse">
            <path d="M0 1 L9 5 L0 9 Z" fill={fill} />
          </marker>
        ))}
      </defs>
    </svg>
  )
}
