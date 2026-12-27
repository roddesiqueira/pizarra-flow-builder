import type { Rect } from './model'

/** A card, and how far below its top its side ports are: lined up by them, the arrows run straight. */
export type Box = Rect & { port: number }
export type Guide = { axis: 'x' | 'y'; at: number; from: number; to: number }

/** Only what is around counts, or on a full board everything would line up with something. */
const REACH = 500

const near = (a: number, aSize: number, b: number, bSize: number) => Math.max(b - a - aSize, a - b - bSize, 0)

/** The nearest shift of at most `close` that lines the box up with another one, and the line to draw. */
export function lineUp(box: Box, others: Box[], close: number): { dx: number; dy: number; guides: Guide[] } {
  const along = (marks: (r: Box) => number[], away: (r: Box) => number, span: (r: Box) => [number, number], axis: Guide['axis']) => {
    const mine = marks(box)
    const around = others.filter((o) => away(o) <= REACH)
    const best = around
      .flatMap((o) => marks(o).map((m, i) => ({ i, by: m - mine[i]!, away: away(o) })))
      .filter((c) => Math.abs(c.by) <= close)
      // Of those just as near, the middle one says most.
      .sort((p, q) => Math.abs(p.by) - Math.abs(q.by) || +(q.i === 1) - +(p.i === 1) || p.away - q.away)[0]
    if (!best) return { by: 0, guides: [] }
    const at = mine[best.i]! + best.by
    const ends = [box, ...around.filter((o) => Math.abs(marks(o)[best.i]! - at) < 0.5)].flatMap(span)
    return { by: best.by, guides: [{ axis, at, from: Math.min(...ends), to: Math.max(...ends) }] }
  }
  const x = along((r) => [r.x, r.x + r.width / 2, r.x + r.width], (o) => near(box.y, box.height, o.y, o.height), (r) => [r.y, r.y + r.height], 'x')
  const y = along((r) => [r.y, r.y + r.port, r.y + r.height], (o) => near(box.x, box.width, o.x, o.width), (r) => [r.x, r.x + r.width], 'y')
  return { dx: x.by, dy: y.by, guides: [...x.guides, ...y.guides] }
}
