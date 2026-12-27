import { Position } from '@xyflow/react'

export type Point = { x: number; y: number }
export type Rect = Point & { width: number; height: number }
type End = Point & { side: Position; card: Rect }

/** How far from a card the line runs. */
const GAP = 20
const CORNER = 6
/** Each corner costs as much as this much line. */
const TURN = 80
/** Each pixel behind another card costs as much as this many of line: it goes a long way around before hiding. */
const HIDDEN = 40
/** Closer than this to another card, a line counts as hidden, and closer than the second one it looks stuck to it. */
const TOUCH = 3
const CLOSE = 10
/** Two arrows nearer than this look like one, so the one that goes around leaves this other distance. */
const JOINED = 6
const LANE = 10
/** Each pixel along another arrow. Better than hiding, worse than a longer way. */
const SHARED = 6

const OUT: Record<Position, Point> = {
  [Position.Left]: { x: -1, y: 0 },
  [Position.Right]: { x: 1, y: 0 },
  [Position.Top]: { x: 0, y: -1 },
  [Position.Bottom]: { x: 0, y: 1 },
}

const hits = (a: Point, b: Point, r: Rect) =>
  Math.min(a.x, b.x) < r.x + r.width + 1 && Math.max(a.x, b.x) > r.x - 1 &&
  Math.min(a.y, b.y) < r.y + r.height + 1 && Math.max(a.y, b.y) > r.y - 1

/** How much of a level or upright line is over a card with this much margin. */
function over(a: Point, b: Point, r: Rect, margin: number) {
  const width = Math.min(Math.max(a.x, b.x), r.x + r.width + margin) - Math.max(Math.min(a.x, b.x), r.x - margin)
  const height = Math.min(Math.max(a.y, b.y), r.y + r.height + margin) - Math.max(Math.min(a.y, b.y), r.y - margin)
  return width < 0 || height < 0 ? 0 : Math.max(width, height)
}

/** A straight stretch of an arrow. */
export type Line = [Point, Point]
export const linesOf = (points: Point[]): Line[] => points.slice(1).map((p, i) => [points[i]!, p])
/** Whether an arrow goes behind one of the cards. */
export const meets = (lines: Line[], cards: Rect[]) => cards.some((r) => lines.some(([p, q]) => over(p, q, r, TOUCH) > 0))

/** How much of two spans is the same, whichever way they go. */
const span = (a1: number, a2: number, b1: number, b2: number) =>
  Math.max(0, Math.min(Math.max(a1, a2), Math.max(b1, b2)) - Math.max(Math.min(a1, a2), Math.min(b1, b2)))

/** How far a line runs along another one. Crossing it is fine. */
function beside(a: Point, b: Point, l: Line) {
  const p = l[0]
  const q = l[1]
  if (a.y === b.y && p.y === q.y && Math.abs(a.y - p.y) < JOINED) return span(a.x, b.x, p.x, q.x)
  if (a.x === b.x && p.x === q.x && Math.abs(a.x - p.x) < JOINED) return span(a.y, b.y, p.y, q.y)
  return 0
}

/** Halfway between two spans, when there is a gap between them. */
const between = (a: number, aSize: number, b: number, bSize: number) =>
  a + aSize <= b ? [(a + aSize + b) / 2] : b + bSize <= a ? [(b + bSize + a) / 2] : []

/** How far to go straight out of a card before turning: up to the middle when there is little room. */
function stub({ x, y, side }: End, other: Rect) {
  const room = { left: x - other.x - other.width, right: other.x - x, top: y - other.y - other.height, bottom: other.y - y }[side]
  return room > 0 ? Math.min(GAP, room / 2) : GAP
}

/** The same, with a third card right in front of the port. */
const stubBefore = (end: End, others: Rect[]) =>
  Math.min(GAP, ...others.filter((r) => over(end, { x: end.x + OUT[end.side].x * GAP * 2, y: end.y + OUT[end.side].y * GAP * 2 }, r, 0) > 0)
    .map((r) => Math.max(2, stub(end, r))))

const sorted = (values: number[]) => [...new Set(values)].sort((p, q) => p - q)

/** What is still to be looked at, the lowest rank first and, among equals, the one that has waited longest. */
class Queue {
  private items: { k: number; rank: number; since: number }[] = []
  private before(i: number, j: number) {
    const [a, b] = [this.items[i]!, this.items[j]!]
    return a.rank < b.rank || (a.rank === b.rank && a.since < b.since)
  }
  private swap(i: number, j: number) {
    const item = this.items[i]!
    this.items[i] = this.items[j]!
    this.items[j] = item
  }
  add(k: number, rank: number, since: number) {
    let i = this.items.push({ k, rank, since }) - 1
    for (let up = (i - 1) >> 1; i && this.before(i, up); up = (i - 1) >> 1) {
      this.swap(i, up)
      i = up
    }
  }
  take() {
    if (!this.items.length) return null
    this.swap(0, this.items.length - 1)
    const first = this.items.pop()!
    for (let i = 0; ; ) {
      let least = i
      for (const j of [2 * i + 1, 2 * i + 2]) if (j < this.items.length && this.before(j, least)) least = j
      if (least === i) return first
      this.swap(i, least)
      i = least
    }
  }
}

/** The corners of a line made of right angles that goes around both of its cards, and around the others whenever there is a way. */
export function elbowPoints(from: End, to: End, others: Rect[] = [], lines: Line[] = []): Point[] {
  const out = OUT[from.side]
  const into = OUT[to.side]
  const ahead = (to.x - from.x) * out.x + (to.y - from.y) * out.y
  const aside = Math.abs((to.x - from.x) * out.y) + Math.abs((to.y - from.y) * out.x)
  const faced = out.x === -into.x && out.y === -into.y && ahead > 0
  // Almost level, a line reads better than a step of a couple of pixels.
  if (faced && aside <= 3 && !others.length && !lines.length) return [from, to]
  const leave = Math.min(stub(from, to.card), stubBefore(from, others), faced ? ahead / 2 : GAP)
  const arrive = Math.min(stub(to, from.card), stubBefore(to, others), faced ? ahead / 2 : GAP)
  const start = { x: from.x + out.x * leave, y: from.y + out.y * leave }
  const end = { x: to.x + into.x * arrive, y: to.y + into.y * arrive }

  const [a, b] = [from.card, to.card]
  const midX = [...between(a.x, a.width, b.x, b.width), (start.x + end.x) / 2][0]!
  const midY = [...between(a.y, a.height, b.y, b.height), (start.y + end.y) / 2][0]!
  const cards = [a, b, ...others]
  // Between two cards with little room the line goes through the middle.
  const narrow = (gap: (r: Rect, o: Rect) => number[], edge: (r: Rect) => [number, number]) =>
    others.flatMap((r) => cards.flatMap((o) => gap(r, o).filter((m) => edge(r).some((e) => Math.abs(m - e) < GAP))))
  const xs = sorted([
    start.x, end.x, midX, ...cards.flatMap((r) => [r.x - GAP, r.x + r.width + GAP]),
    ...narrow((r, o) => between(r.x, r.width, o.x, o.width), (r) => [r.x, r.x + r.width]),
    ...lines.flatMap(([p, q]) => (p.x === q.x ? [p.x - LANE, p.x + LANE] : [])),
  ])
  const ys = sorted([
    start.y, end.y, midY, ...cards.flatMap((r) => [r.y - GAP, r.y + r.height + GAP]),
    ...narrow((r, o) => between(r.y, r.height, o.y, o.height), (r) => [r.y, r.y + r.height]),
    ...lines.flatMap(([p, q]) => (p.y === q.y ? [p.y - LANE, p.y + LANE] : [])),
  ])

  // Shortest way over the grid of those lines. A state is a crossing and the direction it is reached in.
  const DIRS = [OUT.right, OUT.bottom, OUT.left, OUT.top]
  const [nx, ny] = [xs.length, ys.length]
  /** What each step between two crossings costs, to the right and down, worked out the first time it is needed. */
  const steps = [new Float64Array(nx * ny).fill(-1), new Float64Array(nx * ny).fill(-1)]
  const stepCost = (i: number, j: number, down: boolean) => {
    const known = steps[+down]![i * ny + j]!
    if (known >= 0) return known
    const here = { x: xs[i]!, y: ys[j]! }
    const there = { x: xs[down ? i : i + 1]!, y: ys[down ? j + 1 : j]! }
    let sum = Infinity
    if (!hits(here, there, a) && !hits(here, there, b)) {
      // Of the ways that are just as short, the one that keeps to the middle.
      sum = there.x - here.x + there.y - here.y + ((down ? here.x === midX : here.y === midY) ? 0 : 0.5)
      for (const r of others) {
        const near = over(here, there, r, CLOSE)
        if (near) sum += near * 2 + over(here, there, r, TOUCH) * HIDDEN
      }
      for (const l of lines) sum += beside(here, there, l) * SHARED
    }
    steps[+down]![i * ny + j] = sum
    return sum
  }
  // With nothing to go around, all directions are looked at alike; otherwise, first towards the end.
  const free = !others.length && !lines.length
  /** The least that can be left from a crossing: the distance and the corners it cannot do without. */
  const left = (i: number, j: number, d: number) => {
    if (free) return 0
    const [dx, dy] = [end.x - xs[i]!, end.y - ys[j]!]
    const towards = DIRS[d]!.x * dx + DIRS[d]!.y * dy > 0
    const corners = !dx && !dy ? 0 : (dx && dy ? 1 : 0) + (towards ? 0 : 1)
    return Math.abs(dx) + Math.abs(dy) + corners * TURN
  }

  const cost = new Float64Array(nx * ny * 4).fill(Infinity)
  const prev = new Int32Array(nx * ny * 4).fill(-1)
  /** When each state started to wait, from 1, or 0 if it is not waiting. */
  const waiting = new Int32Array(nx * ny * 4)
  let turn = 0
  const queue = new Queue()
  const wait = (k: number, total: number, from: number, rest: number) => {
    cost[k] = total
    prev[k] = from
    waiting[k] ||= ++turn
    queue.add(k, total + rest, waiting[k]!)
  }
  const [i0, j0] = [xs.indexOf(start.x), ys.indexOf(start.y)]
  wait((i0 * ny + j0) * 4 + DIRS.indexOf(out), 0, -1, left(i0, j0, DIRS.indexOf(out)))
  let best = Infinity
  let last = -1
  for (let cur = queue.take(); cur; cur = queue.take()) {
    if (cur.rank >= best) break
    if (!waiting[cur.k]) continue
    waiting[cur.k] = 0
    const spent = cost[cur.k]!
    const d = cur.k % 4
    const j = (cur.k >> 2) % ny
    const i = ((cur.k >> 2) - j) / ny
    if (xs[i] === end.x && ys[j] === end.y) {
      const turns = DIRS[d]!.x === -into.x && DIRS[d]!.y === -into.y ? 0 : DIRS[d]!.x === into.x && DIRS[d]!.y === into.y ? Infinity : 1
      if (spent + turns * TURN < best) {
        best = spent + turns * TURN
        last = cur.k
      }
    }
    for (let n = 0; n < 4; n++) {
      if ((n + 2) % 4 === d) continue
      const { x, y } = DIRS[n]!
      const [i2, j2] = [i + x, j + y]
      if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny) continue
      const total = spent + stepCost(Math.min(i, i2), Math.min(j, j2), y !== 0) + (n === d ? 0 : TURN)
      const k = (i2 * ny + j2) * 4 + n
      if (total < cost[k]!) wait(k, total, cur.k, left(i2, j2, n))
    }
  }

  const way: Point[] = []
  for (let k = last; k >= 0; k = prev[k]!) {
    const j = (k >> 2) % ny
    way.unshift({ x: xs[((k >> 2) - j) / ny]!, y: ys[j]! })
  }
  // One card on top of the other: there is no way around them.
  if (!way.length) way.push(start, out.x ? { x: start.x, y: end.y } : { x: end.x, y: start.y }, end)
  const all = [from, ...way, to].map(({ x, y }) => ({ x, y })).filter((p, i, list) => !i || p.x !== list[i - 1]!.x || p.y !== list[i - 1]!.y)
  return all.filter((p, i) => {
    const [q, r] = [all[i - 1], all[i + 1]]
    return !q || !r || !((q.x === p.x && p.x === r.x) || (q.y === p.y && p.y === r.y))
  })
}

/** Ways already worked out: while a component is dragged, most arrows find the same as a moment ago. */
const found = new Map<string, Point[]>()
function wayBetween(...input: [from: End, to: End, others: Rect[], lines: Line[]]) {
  const key = JSON.stringify(input)
  let points = found.get(key)
  if (!points) {
    if (found.size >= 2000) found.clear()
    points = elbowPoints(...input)
    found.set(key, points)
  }
  return [...points]
}

/**
 * The line that joins two cards without going behind any other, and the cards it had to go around.
 * Only those it runs into count, so an arrow with nothing in its way is drawn as always.
 * It also keeps apart from the `lines` of other arrows.
 */
export function elbowAround(from: End, to: End, others: Rect[], lines: Line[] = []): { points: Point[]; around: Rect[] } {
  let around: Rect[] = []
  let apart: Line[] = []
  for (;;) {
    const points = wayBetween(from, to, around, apart)
    const met = others.filter((r) => !around.includes(r) && points.some((p, i) => i > 0 && over(points[i - 1]!, p, r, TOUCH) > 0))
    const joined = lines.filter((l) => !apart.includes(l) && points.some((p, i) => i > 0 && beside(points[i - 1]!, p, l) > 0))
    if (!met.length && !joined.length) return { points, around }
    around = [...around, ...met]
    apart = [...apart, ...joined]
  }
}

/** The same line with its corners rounded. */
export function elbowPath(points: Point[], corner = CORNER) {
  const last = points.length - 1
  return points.reduce((path, p, i) => {
    if (!i) return `M${p.x},${p.y}`
    if (i === last) return `${path} L${p.x},${p.y}`
    const [q, r] = [points[i - 1]!, points[i + 1]!]
    const [before, after] = [Math.hypot(p.x - q.x, p.y - q.y), Math.hypot(r.x - p.x, r.y - p.y)]
    const size = Math.min(corner, before / 2, after / 2)
    const towards = (o: Point, length: number) => `${p.x + ((o.x - p.x) * size) / (length || 1)},${p.y + ((o.y - p.y) * size) / (length || 1)}`
    return `${path} L${towards(q, before)} Q${p.x},${p.y} ${towards(r, after)}`
  }, '')
}

/** Where on the line a label has most room from the cards; if it is all the same, in the middle. With its `size`, it also avoids covering them. */
export function elbowLabel(points: Point[], cards: Rect[], size?: { width: number; height: number }): Point {
  const spots = points.slice(1).flatMap((p, i) => {
    const q = points[i]!
    return [0.3, 0.4, 0.5, 0.6, 0.7].map((t) => ({ x: q.x + (p.x - q.x) * t, y: q.y + (p.y - q.y) * t, i, t }))
  })
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y))
  const total = lengths.reduce((s, l) => s + l, 0)
  /** How much of the label, from 0 to 1, would be over the card it covers most. */
  const covered = (s: Point) =>
    size
      ? Math.max(0, ...cards.map((r) => {
          const w = Math.min(s.x + size.width / 2, r.x + r.width) - Math.max(s.x - size.width / 2, r.x)
          const h = Math.min(s.y + size.height / 2, r.y + r.height) - Math.max(s.y - size.height / 2, r.y)
          return w > 0 && h > 0 ? (w * h) / (size.width * size.height) : 0
        }))
      : 0
  const score = (s: (typeof spots)[number]) => {
    // Labels are wide and low, so they need more room at the sides.
    const room = Math.min(2, ...cards.map((r) =>
      Math.max((r.x - s.x) / 60, (s.x - r.x - r.width) / 60, (r.y - s.y) / 16, (s.y - r.y - r.height) / 16)))
    const along = lengths.slice(0, s.i).reduce((sum, l) => sum + l, 0) + lengths[s.i]! * s.t
    return room - covered(s) * 4 - Math.abs(along / (total || 1) - 0.5)
  }
  const { x, y } = spots.reduce((best, s) => (score(s) > score(best) + 1e-6 ? s : best))
  return { x, y }
}
