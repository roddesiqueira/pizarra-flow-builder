import { getBezierPath, Position } from '@xyflow/react'
import { elbowAround, elbowLabel, elbowPath, type Line, linesOf, meets, type Rect } from './elbow'
import type { EdgeLine } from './model'

export type Ends = Pick<Parameters<typeof getBezierPath>[0], 'sourceX' | 'sourceY' | 'targetX' | 'targetY'> & {
  sourcePosition: Position
  targetPosition: Position
}

/** Corners round enough to go with the curves. */
const ROUND = 24

const isUpright = (p: Position) => p === Position.Top || p === Position.Bottom

/** How far along a bent arrow its label goes, from the end that is on a side: the middle is over the other card. */
const BENT = 0.35
const BENT_BACK = 0.62

/** The line, where its label goes and the straight stretches it is made of, if it is not a curve. */
type Route = [path: string, x: number, y: number, lines?: Line[]]

/** What a line keeps away from: components, and the lines and labels of other arrows. And the size of its own label. */
type Busy = { cards?: Rect[]; lines?: Line[]; labels?: Rect[]; size?: Arrow['label'] }

/** The numbers of a curve: its start, its two handles and its end. */
const numbersOf = (path: string) => path.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number)
const along = (n: number[], i: number, t: number) =>
  (1 - t) ** 3 * n[i]! + 3 * (1 - t) ** 2 * t * n[i + 2]! + 3 * (1 - t) * t * t * n[i + 4]! + t ** 3 * n[i + 6]!

const STEPS = Array.from({ length: 97 }, (_, i) => i / 96)

/** Whether a curve goes behind one of the cards. */
function runsInto(path: string, cards: Rect[]) {
  if (!cards.length) return false
  const n = numbersOf(path)
  const spots = STEPS.map((t) => ({ x: along(n, 0, t), y: along(n, 1, t) }))
  return cards.some((r) => spots.some((s) => s.x > r.x && s.x < r.x + r.width && s.y > r.y && s.y < r.y + r.height))
}

/** The line of an arrow. If it is a curve and there is something in its way, it becomes a line with round corners. */
export function route(p: Ends, line: EdgeLine = 'elbow', cards?: { source: Rect; target: Rect }, busy: Busy = {}): Route {
  if (line === 'curved') {
    const curve = curved(p)
    if (curve && !runsInto(curve[0], busy.cards ?? [])) return curve
  }
  return angled(p, line, cards, busy)
}

function angled(p: Ends, line: EdgeLine, cards: { source: Rect; target: Rect } | undefined, busy: Busy): Route {
  const { sourceX: sx, sourceY: sy, targetX: tx, targetY: ty } = p
  const { source, target } = cards ?? { source: { x: sx, y: sy, width: 0, height: 0 }, target: { x: tx, y: ty, width: 0, height: 0 } }
  const from = { x: sx, y: sy, side: p.sourcePosition, card: source }
  const to = { x: tx, y: ty, side: p.targetPosition, card: target }
  // Always worked out from the same end, so that an arrow turned around keeps its line even when there are two as short.
  const back = tx < sx || (tx === sx && ty < sy)
  const [first, last] = back ? [to, from] : [from, to]
  const { points } = elbowAround(first, last, busy.cards ?? [], busy.lines)
  const label = elbowLabel(points, [first.card, last.card, ...(busy.cards ?? []), ...(busy.labels ?? [])], busy.size ?? undefined)
  const lines = linesOf(points)
  return [elbowPath(back ? points.reverse() : points, line === 'elbow' ? undefined : ROUND), label.x, label.y, lines]
}

/** Null when it leaves and arrives by the same side, left or right: a curve would go behind one of its own cards. */
function curved(p: Ends): Route | null {
  const { sourceX: sx, sourceY: sy, targetX: tx, targetY: ty } = p
  const from = isUpright(p.sourcePosition)
  const to = isUpright(p.targetPosition)
  if (!from && p.sourcePosition === p.targetPosition) return null
  if (from && p.sourcePosition === p.targetPosition) {
    // Out and in by the same side: it goes around, or it would run along the edge of both cards.
    const reach = 40 + Math.min(60, Math.abs(tx - sx) * 0.12)
    const y = p.sourcePosition === Position.Top ? Math.min(sy, ty) - reach : Math.max(sy, ty) + reach
    return [`M${sx},${sy} C${sx},${y} ${tx},${y} ${tx},${ty}`, (sx + tx) / 2, (sy + ty + 6 * y) / 8]
  }
  const [path, x, y] = getBezierPath(p)
  if (from === to) return [path, x, y]
  // Going back, that end first loops around its own card, so the free stretch is further along.
  const rightwards = from ? p.targetPosition === Position.Left : p.sourcePosition === Position.Right
  const share = (rightwards ? tx < sx : tx > sx) ? BENT_BACK : BENT
  const t = from ? 1 - share : share
  const n = numbersOf(path)
  return [path, along(n, 0, t), along(n, 1, t)]
}

export type Arrow = {
  id: string
  ends: Ends
  line: EdgeLine
  source: string
  target: string
  /** The size of what is written on it. */
  label: { width: number; height: number } | null
}

/** The lines of all the arrows of a board, each one around the `cards` it does not join. */
export function routeAll(arrows: Arrow[], cards: Map<string, Rect>): Map<string, Route> {
  const done = new Map<string, Route>()
  const lines: Line[] = []
  const labels: Rect[] = []
  const add = ({ id, label }: Arrow, way: Route) => {
    done.set(id, way)
    lines.push(...(way[3] ?? []))
    if (label) labels.push({ x: way[1] - label.width / 2, y: way[2] - label.height / 2, ...label })
  }
  const all = [...cards]
  // First the ones with a clear way, which stay as they are; then the others look for a way between them.
  const blocked: (() => void)[] = []
  for (const a of arrows) {
    const [source, target] = [cards.get(a.source), cards.get(a.target)]
    const ends = source && target && { source, target }
    const others = all.flatMap(([id, r]) => (id === a.source || id === a.target ? [] : [r]))
    const way = route(a.ends, a.line, ends)
    if (way[3] ? !meets(way[3], others) : !runsInto(way[0], others)) add(a, way)
    else blocked.push(() => add(a, route(a.ends, a.line, ends, { cards: others, lines, labels, size: a.label })))
  }
  for (const go of blocked) go()
  return done
}
