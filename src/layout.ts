import { Graph, layout as dagreLayout } from '@dagrejs/dagre'
import { type CardShape, type NodeData, DEFAULT_SIZE, type Aspects, ASPECTS, aspectSummary, type BoardEdge, type BoardNode, type CatalogItem, hasAspect, type Look, parentZones, parseColumns, rectOf, SHAPE } from './model'
import { canReplace, dataAs } from './replace'

export type Spacing = 'compact' | 'roomy'

/** What the board is showing. What it hides gets its room anyway, so showing it later never breaks the order. */
type Shown = Pick<Look, 'columns' | 'decisions' | 'details'>

const GAP: Record<Spacing, { nodesep: number; ranksep: number }> = {
  compact: { nodesep: 32, ranksep: 70 },
  roomy: { nodesep: 64, ranksep: 130 },
}

const PAD = 32

/** How far below the top of a node its ports are. Cards can grow downwards; their ports do not move. */
export function portY(n: BoardNode, height: number) {
  if (n.type === 'wide') return Math.min(28, height / 2)
  if (n.type === 'tile') return Math.min(28, height / 2)
  return height / 2
}

/** Roughly how tall a text is when drawn this wide, with its own line breaks. */
const textHeight = (text: string, room: number) =>
  text.trim() ? text.trimEnd().split('\n').reduce((n, l) => n + Math.max(1, Math.ceil((l.length * 5.8) / room)), 0) * 16 + 14 : 0

/** The lines a text of one paragraph takes. */
const wrapped = (text: string, letter: number, room: number) => Math.max(1, Math.ceil((text.length * letter) / room))

/** Roughly how wide a card is with this written in it. As in the styles. */
function cardWidth(shape: 'wide' | 'tile', { label, sub, text, columns }: Pick<NodeData, 'label' | 'sub' | 'text' | 'columns'>) {
  const table = parseColumns(columns)
  if (shape === 'tile') return table.length ? 170 : text.trim() ? 150 : 120
  const longest = Math.max(...text.trimEnd().split('\n').map((l) => l.length))
  return Math.min(250, Math.max(170, Math.max(...label.split('\n').map((l) => l.length)) * 7 + 62, sub.length * 5.8 + 62, longest * 5.8 + 22, ...table.map((c) => (c.name.length + c.type.length) * 6.4 + 60)))
}

/** Roughly how tall a box this wide has to be for what is written in it. */
function boxHeight({ kind, icon, label, sub, text, columns }: NodeData, width: number, shown: Pick<Shown, 'details' | 'columns'>) {
  const room = width - 26
  const name = label.split('\n').reduce((h, l) => h + wrapped(l, 6.8, room) * 19, 0)
  const details = shown.details ? (sub ? wrapped(sub, 5.8, room) * 14.3 + 2 : 0) + textHeight(text, room) : 0
  const rows = shown.columns ? parseColumns(columns).length : 0
  return 18 + (kind !== 'box' || icon ? 21 : 0) + name + details + (rows ? rows * 23 + 6 : 0)
}

/** Less than what the tightest layout leaves between two components. */
const CLOSE = 30

/**
 * The same component with another shape. It stays centred where it was, with its ports level, so its arrows keep
 * their way. A tall one keeps its top instead: levelling it would put it over what it has above.
 */
export function reshape(n: BoardNode, shape: CardShape, shown: Pick<Shown, 'details' | 'columns'> = { details: true, columns: true }): BoardNode {
  const { width: _, height: __, measured: ___, ...rest } = n
  const was = rectOf(n)
  const { data } = n
  const seen = { ...data, ...(shown.details ? {} : { sub: '', text: '' }), ...(shown.columns ? {} : { columns: '' }) }
  // Wide enough for what is hidden too: unlike a card, a box does not change its width when it is shown.
  const boxWidth = data.columns.trim() ? 210 : data.text.trim() ? 184 : DEFAULT_SIZE.box.width
  // With some height to spare: if it had to grow afterwards, its ports would not be level any more.
  const size = shape === 'box'
    ? { width: boxWidth, height: Math.max(DEFAULT_SIZE.box.height, Math.ceil(boxHeight(data, boxWidth, shown) / 2) * 2 + 6) }
    : { width: cardWidth(shape, seen), height: DEFAULT_SIZE[shape].height }
  const next: BoardNode = { ...rest, type: shape, ...(shape === 'box' ? size : {}) }
  const level = portY(n, was.height) - portY(next, size.height)
  return {
    ...next,
    position: {
      x: Math.round(was.x + (was.width - size.width) / 2),
      y: Math.round(was.y + (Math.abs(level) <= CLOSE ? level : 0)),
    },
  }
}

/** The same place on the board and the same arrows, for another component. A shape picked by hand stays. */
export function replaced(n: BoardNode, item: CatalogItem, shown?: Pick<Shown, 'details' | 'columns'>): BoardNode {
  if (!canReplace(n.data) || !canReplace(item)) return n
  const next = { ...n, data: dataAs(n.data, item) }
  const shape = SHAPE[item.kind] as CardShape
  return n.type === SHAPE[n.data.kind] && n.type !== shape ? reshape(next, shape, shown) : next
}

/** Roughly how tall a list of decisions is when drawn this wide. */
function decisionsHeight({ data }: { data?: { aspects: Aspects } }, width: number) {
  const perLine = Math.max(8, Math.floor((width - 38) / 5.6))
  const set = ASPECTS.map((a) => data?.aspects[a.id]).filter(hasAspect)
  return set.reduce((h, a) => h + Math.ceil(aspectSummary(a).length / perLine) * 14 + 5, set.length ? 11 : 0)
}

/** The size of a component with everything it has, also what is hidden and so left out of what was measured. */
function fullSize(n: BoardNode, shown: Shown) {
  const { width, height } = rectOf(n)
  // The decisions of a box hang below it, outside its own size.
  if (n.type === 'box') {
    // Showing its description makes it taller, if it did not have the room already.
    const needed = shown.details && shown.columns ? 0 : boxHeight(n.data, width, { details: true, columns: true })
    return { width, height: Math.max(height, needed) + decisionsHeight(n, width) }
  }
  if (n.type !== 'wide' && n.type !== 'tile') return { width, height }
  const { label, sub } = n.data
  const columns = shown.columns ? [] : parseColumns(n.data.columns)
  const hiddenSub = shown.details ? '' : sub
  const hiddenText = shown.details ? '' : n.data.text
  const full = Math.max(width, cardWidth(n.type, { label: '', sub: hiddenSub, text: hiddenText, columns: shown.columns ? '' : n.data.columns }))
  let extra = columns.length * 21 + textHeight(hiddenText, full - (n.type === 'tile' ? 16 : 22))
  if (hiddenSub) {
    if (n.type === 'tile') extra += wrapped(hiddenSub, 5.8, full - 16) * 14.3 + 2
    else {
      const name = 18 + wrapped(label, 7, full - 62) * 17
      extra += Math.max(54, name + 2 + wrapped(hiddenSub, 5.8, full - 62) * 14.3) - Math.max(54, name)
    }
  }
  if (!shown.decisions) extra += decisionsHeight(n, full)
  return { width: full, height: height + extra }
}

/** Room for the tag, title and text a zone shows above its content. */
function zoneHeader(zone: BoardNode, width: number) {
  const { label, text } = zone.data
  const perLine = Math.max(10, Math.floor((width - 40) / 6.2))
  const lines = text.trim() ? text.trimEnd().split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0) : 0
  const decisions = decisionsHeight(zone, width - 40)
  // Without a title there is still the line that invites to write one, and the list has a margin and a frame.
  return 40 + (label ? 30 : 20) + lines * 18 + (lines ? 10 : 0) + (decisions ? decisions + 9 : 0)
}

/** What an arrow has written on it, or null when there is nothing. It wraps at 180px, as in the styles. */
export function labelSize(e: BoardEdge) {
  const label = e.data?.label ?? ''
  const set = ASPECTS.map((a) => aspectSummary(e.data?.aspects[a.id])).filter(Boolean)
  if (!label && !set.length) return null
  const width = Math.min(180, Math.max(label.length * 7 + 16, ...set.map((t) => t.length * 6 + 38)))
  const text = label ? Math.ceil((label.length * 6) / 166) * 13 + 7 : 0
  return { width, height: text + (set.length ? decisionsHeight(e, width) : 0) }
}

/** 1 when the arrow goes straight down (out of the bottom, into the top), -1 when it goes straight up. */
function upright(e: BoardEdge) {
  if (e.sourceHandle === 'bottom' && e.targetHandle === 'top') return 1
  return e.sourceHandle === 'top' && e.targetHandle === 'bottom' ? -1 : 0
}

const isSide = (handle: unknown) => handle !== 'top' && handle !== 'bottom'

/** One end on a side and the other at the top or at the bottom. */
const bent = (e: BoardEdge) => (e.sourceHandle === 'top' || e.sourceHandle === 'bottom') === isSide(e.targetHandle)

/**
 * Left-to-right layout, except for what is joined by upright arrows, which is stacked.
 * One zone at a time from the inside out: a zone is laid out, measured, and then placed as
 * a single block in the level above. That is what keeps zones from overlapping each other
 * or swallowing nodes that are not theirs.
 */
export function arrange(nodes: BoardNode[], edges: BoardEdge[], spacing: Spacing, shown: Shown = { columns: true, decisions: true, details: true }): BoardNode[] {
  if (!nodes.length) return nodes
  const parents = parentZones(nodes)
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const children = new Map<string, BoardNode[]>()
  for (const n of nodes) {
    const p = parents.get(n.id) ?? ''
    children.set(p, [...(children.get(p) ?? []), n])
  }

  /** The ancestor of `id` that sits directly in `level`. */
  const liftTo = (id: string, level: string): string | undefined => {
    let cur: string | undefined = id
    while (cur !== undefined) {
      const p: string = parents.get(cur) ?? ''
      if (p === level) return cur
      cur = p || undefined
    }
    return undefined
  }

  // The label goes halfway along its arrow, so where several arrows meet, the labels are only half as
  // far apart as the other ends. Those ends need room for twice the label, and more when the arrows
  // bend: their labels are nearer to the end that is on a side.
  const labels = new Map(edges.map((e) => [e, labelSize(e)]))
  const room = new Map<string, number>()
  const sideRoom = new Map<string, number>()
  for (const [near, far] of [['source', 'target'], ['target', 'source']] as const)
    for (const [e, label] of labels) {
      const up = upright(e) !== 0
      // Stacked, the label is also level with the card at the other end of an arrow that has none.
      if (!label || !edges.some((o) => o !== e && o[near] === e[near] && (up || labels.get(o)) && (upright(o) !== 0) === up)) continue
      const map = up ? sideRoom : room
      const times = bent(e) && e.data?.line === 'curved' && isSide(near === 'source' ? e.sourceHandle : e.targetHandle) ? 1.8 : 1
      map.set(e[far], Math.max(map.get(e[far]) ?? 0, ((up ? label.width : label.height) + 6) * times - GAP[spacing].nodesep / 2))
    }

  const size = new Map<string, { width: number; height: number }>()
  const offset = new Map<string, { x: number; y: number }>()

  const putEdge = (g: Graph, a: string, b: string, e: BoardEdge) => {
    const label = labels.get(e)
    // Several arrows can join the same two zones; the gap has to fit the biggest label.
    const other = g.edge(a, b) as { width?: number; height?: number } | undefined
    const width = Math.max(label ? label.width + (bent(e) ? 40 : 0) : 0, other?.width ?? 0)
    const height = Math.max(label?.height ?? 0, other?.height ?? 0)
    g.setEdge(a, b, width ? { width, height, labelpos: 'c' } : {})
  }

  type Link = { e: BoardEdge; a: string; b: string }

  /** Which nodes of a level go in the same stack, and the arrows that go across. */
  const stacks = (level: string) => {
    const links = edges.flatMap((e): Link[] => {
      const a = liftTo(e.source, level)
      const b = liftTo(e.target, level)
      return a && b && a !== b ? [{ e, a, b }] : []
    })
    const across = links.filter((l) => !upright(l.e))
    const parent = new Map<string, string>()
    const stackOf = (id: string): string => (parent.has(id) ? stackOf(parent.get(id)!) : id)
    const leadsTo = (from: string, to: string) => {
      const seen = new Set([from])
      for (const id of seen) {
        if (id === to) return true
        for (const l of across) if (stackOf(l.a) === id) seen.add(stackOf(l.b))
      }
      return false
    }
    for (const l of links) {
      if (!upright(l.e)) continue
      const a = stackOf(l.a)
      const b = stackOf(l.b)
      // Two steps of the same flow keep their place in it, whatever else joins them.
      if (a !== b && !leadsTo(a, b) && !leadsTo(b, a)) parent.set(b, a)
    }
    return { stackOf, across, links }
  }

  /** Something the left-to-right layout places as one piece. `port` is how far down its arrows come in. */
  type Unit = { width: number; height: number; port: number; room: number; at: Map<string, { x: number; y: number }> }

  const stackUp = (members: BoardNode[], level: string, across: Link[]): Unit => {
    const portOf = (k: BoardNode) => portY(k, k.type === 'box' ? rectOf(k).height : size.get(k.id)!.height)
    const g = new Graph()
    g.setGraph({ rankdir: 'TB', ...GAP[spacing] })
    g.setDefaultEdgeLabel(() => ({}))
    for (const k of members) {
      const { width, height } = size.get(k.id)!
      g.setNode(k.id, { width: Math.max(width, (sideRoom.get(k.id) ?? 0) * 2), height })
    }
    for (const e of edges) {
      const a = liftTo(e.source, level)
      const b = liftTo(e.target, level)
      const way = upright(e)
      if (!way || !a || !b || a === b || !g.hasNode(a) || !g.hasNode(b)) continue
      if (way > 0) putEdge(g, a, b, e)
      else putEdge(g, b, a, e)
    }
    dagreLayout(g)
    const boxes = members.map((k) => {
      const p = g.node(k.id) as { x: number; y: number }
      const s = size.get(k.id)!
      return { k, x: p.x - s.width / 2, y: p.y - s.height / 2, ...s }
    })
    const ins = (b: { k: BoardNode }) => across.filter((l) => l.b === b.k.id).length
    const outs = (b: { k: BoardNode }) => across.filter((l) => l.a === b.k.id).length
    // Side by side, the arrows of one would go through the others: each goes a step further down.
    const rows = new Map<number, typeof boxes>()
    for (const b of boxes) {
      const middle = Math.round(b.y + b.height / 2)
      rows.set(middle, [...(rows.get(middle) ?? []), b])
    }
    let pushed = 0
    for (const [, row] of [...rows].sort(([p], [q]) => p - q)) {
      const top = Math.min(...row.map((b) => b.y))
      const bottom = Math.max(...row.map((b) => b.y + b.height))
      if (row.length < 2 || !row.some((b) => ins(b) || outs(b))) {
        for (const b of row) b.y += pushed
        continue
      }
      let y = top + pushed
      let end = y
      for (const b of row.sort((p, q) => p.x - q.x)) {
        b.y = y
        end = y + b.height
        y += Math.max(b.height, (room.get(b.k.id) ?? 0) * 2) + GAP[spacing].nodesep
      }
      pushed = end - bottom
    }
    const left = Math.min(...boxes.map((b) => b.x))
    const top = Math.min(...boxes.map((b) => b.y))
    // The one the flow goes through is the one that stays in line with the rest.
    const flow = (b: { k: BoardNode }) => (ins(b) && outs(b) ? 1000 : 0) + ins(b) + outs(b)
    // Among equals, the one from where the arrows of the others have a free way: the lowest when they
    // come from the same place, the highest when they go out.
    const from = across.filter((l) => boxes.some((b) => b.k.id === l.b)).map((l) => l.a)
    const shared = new Set(from).size < from.length
    const free = (b: (typeof boxes)[number]) => (outs(b) && !shared ? -b.y : b.y)
    const main = boxes.reduce((best, b) => (flow(b) > flow(best) || (flow(b) === flow(best) && flow(b) && free(b) > free(best)) ? b : best))
    return {
      width: Math.max(...boxes.map((b) => b.x + b.width)) - left,
      height: Math.max(...boxes.map((b) => b.y + b.height)) - top,
      port: main.y - top + portOf(main.k),
      room: Math.max(...members.map((k) => room.get(k.id) ?? 0)),
      at: new Map(boxes.map((b) => [b.k.id, { x: b.x - left, y: b.y - top }])),
    }
  }

  const layLevel = (level: string): { width: number; height: number } => {
    const kids = children.get(level) ?? []
    for (const k of kids) {
      if (k.type !== 'zone' || !children.has(k.id)) {
        size.set(k.id, fullSize(k, shown))
        continue
      }
      const inner = layLevel(k.id)
      const width = Math.max(220, inner.width + PAD * 2)
      const top = zoneHeader(k, width)
      size.set(k.id, { width, height: inner.height + top + PAD })
      for (const c of children.get(k.id) ?? []) {
        const o = offset.get(c.id)!
        offset.set(c.id, { x: o.x + (width - inner.width) / 2, y: o.y + top })
      }
    }

    const { stackOf, across, links } = stacks(level)
    const units = new Map<string, Unit>()
    for (const k of kids) {
      const root = stackOf(k.id)
      if (units.has(root)) continue
      units.set(root, stackUp(kids.filter((o) => stackOf(o.id) === root), level, across))
    }

    const g = new Graph()
    g.setGraph({ rankdir: 'LR', ...GAP[spacing] })
    g.setDefaultEdgeLabel(() => ({}))
    // Dagre lines up centres. Padding each unit so its port is the centre gives straight arrows.
    for (const [id, u] of units) g.setNode(id, { width: u.width, height: Math.max(u.port, u.height - u.port, u.room) * 2 })
    for (const { e, a, b } of across) if (stackOf(a) !== stackOf(b)) putEdge(g, stackOf(a), stackOf(b), e)
    // An upright arrow back to the step before has its label between the two as well.
    for (const { e, a, b } of links) {
      if (!upright(e) || !labels.get(e) || stackOf(a) === stackOf(b)) continue
      const beside = across.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))
      if (beside) putEdge(g, stackOf(beside.a), stackOf(beside.b), e)
    }
    dagreLayout(g)

    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const k of kids) {
      const u = units.get(stackOf(k.id))!
      const p = g.node(stackOf(k.id)) as { x: number; y: number }
      const s = size.get(k.id)!
      const at = u.at.get(k.id)!
      const x = p.x - u.width / 2 + at.x
      const y = p.y - u.port + at.y
      offset.set(k.id, { x, y })
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x + s.width)
      maxY = Math.max(maxY, y + s.height)
    }
    for (const k of kids) {
      const o = offset.get(k.id)!
      offset.set(k.id, { x: o.x - minX, y: o.y - minY })
    }
    return { width: maxX - minX, height: maxY - minY }
  }
  layLevel('')

  const originX = Math.min(...nodes.map((n) => n.position.x))
  const originY = Math.min(...nodes.map((n) => n.position.y))
  const absolute = (id: string): { x: number; y: number } => {
    const o = offset.get(id)!
    const p = parents.get(id)
    if (!p || !byId.has(p)) return { x: o.x + originX, y: o.y + originY }
    const base = absolute(p)
    return { x: base.x + o.x, y: base.y + o.y }
  }

  return nodes.map((n) => {
    const p = absolute(n.id)
    const position = { x: Math.round(p.x), y: Math.round(p.y) }
    return n.type === 'zone' ? { ...n, position, ...size.get(n.id)! } : { ...n, position }
  })
}

export type Align = 'row' | 'column' | 'spread'

const MIN_GAP = 24

/** Lines up the given nodes, without stacking them; the rest are left alone. */
export function align(nodes: BoardNode[], ids: Set<string>, how: Align): BoardNode[] {
  const picked = nodes.filter((n) => ids.has(n.id))
  if (picked.length < 2) return nodes
  const rects = new Map(picked.map((n) => [n.id, rectOf(n)]))
  const avg = (f: (r: { x: number; y: number; width: number; height: number }) => number) =>
    [...rects.values()].reduce((s, r) => s + f(r), 0) / rects.size
  const next = new Map<string, { x: number; y: number }>()
  if (how === 'row') {
    // By their ports, so the arrows between them come out straight.
    const port = new Map(picked.map((n) => [n.id, portY(n, rects.get(n.id)!.height)]))
    const cy = picked.reduce((s, n) => s + rects.get(n.id)!.y + port.get(n.id)!, 0) / picked.length
    let free = -Infinity
    for (const [id, r] of [...rects].sort((a, b) => a[1].x - b[1].x || a[1].y - b[1].y)) {
      const x = r.x < free ? free + MIN_GAP : r.x
      next.set(id, { x: Math.round(x), y: Math.round(cy - port.get(id)!) })
      free = x + r.width
    }
  } else if (how === 'column') {
    const cx = avg((r) => r.x + r.width / 2)
    let free = -Infinity
    for (const [id, r] of [...rects].sort((a, b) => a[1].y - b[1].y || a[1].x - b[1].x)) {
      const y = r.y < free ? free + MIN_GAP : r.y
      next.set(id, { x: Math.round(cx - r.width / 2), y: Math.round(y) })
      free = y + r.height
    }
  } else {
    const sorted = [...rects].sort((a, b) => a[1].x - b[1].x)
    const first = sorted[0]![1]
    const last = sorted.at(-1)![1]
    const free = last.x + last.width - first.x - sorted.reduce((s, [, r]) => s + r.width, 0)
    const gap = Math.max(MIN_GAP, free / (sorted.length - 1))
    let x = first.x
    for (const [id, r] of sorted) {
      next.set(id, { x: Math.round(x), y: r.y })
      x += r.width + gap
    }
  }
  return nodes.map((n) => {
    const position = next.get(n.id)
    return position ? { ...n, position } : n
  })
}
