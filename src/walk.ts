import { type BoardEdge, type BoardNode, contentOf, parentZones, rectOf } from './model'

/** What stands out on the board. The rest is dimmed. */
export type Lit = { nodes: Set<string>; edges: Set<string> }

/** Everything the data goes through before it gets to a component, and after it. */
export function traceOf(id: string, edges: Pick<BoardEdge, 'id' | 'source' | 'target'>[]) {
  const reach = (from: 'source' | 'target', to: 'source' | 'target') => {
    const seen = new Set([id])
    const lines = new Set<string>()
    for (const at of seen)
      for (const e of edges)
        if (e[from] === at) {
          lines.add(e.id)
          seen.add(e[to])
        }
    seen.delete(id)
    return { seen, lines }
  }
  const before = reach('target', 'source')
  const after = reach('source', 'target')
  return { before: before.seen, after: after.seen, edges: new Set([...before.lines, ...after.lines]) }
}

/** The zones in the order they are read: by rows, from left to right, and what is inside one right after it. */
export function zonesInOrder(nodes: BoardNode[]): BoardNode[] {
  const parents = parentZones(nodes)
  const inside = (parent: string | undefined): BoardNode[] => {
    const rows: BoardNode[][] = []
    const zones = nodes.filter((n) => n.type === 'zone' && parents.get(n.id) === parent)
    for (const z of zones.sort((a, b) => a.position.y - b.position.y)) {
      const r = rectOf(z)
      const row = rows.find(([first]) => {
        const f = rectOf(first!)
        return Math.min(r.y + r.height, f.y + f.height) - r.y > Math.min(r.height, f.height) / 2
      })
      if (row) row.push(z)
      else rows.push([z])
    }
    return rows.flatMap((row) => row.sort((a, b) => a.position.x - b.position.x)).flatMap((z) => [z, ...inside(z.id)])
  }
  return inside(undefined)
}

/** A zone with what is in it, the zones around it and the arrows that come in or go out. */
export function litZone(id: string, nodes: BoardNode[], edges: BoardEdge[]): Lit {
  const parents = parentZones(nodes)
  const lit = new Set([id, ...contentOf([id], nodes).keys()])
  const lines = new Set(edges.filter((e) => lit.has(e.source) || lit.has(e.target)).map((e) => e.id))
  for (let up = parents.get(id); up !== undefined; up = parents.get(up)) lit.add(up)
  return { nodes: lit, edges: lines }
}
