import { type Connection, NodeChangeset, type OnEdgesChange, type OnNodesChange } from '@xyflow/react'
import { create } from 'zustand'
import { type Guide, lineUp } from './guides'
import { t } from './i18n'
import { type Align, align, arrange, portY, replaced, reshape, type Spacing } from './layout'
import { nextTable } from './layers'
import { renamedEdge, renamedNode } from './repeat'
import { differs } from './replace'
import {
  type CatalogItem,
  type AspectId,
  type Aspects,
  type AspectValue,
  type Board,
  type BoardEdge,
  type BoardNode,
  canTurn,
  arrives,
  cleanAspects,
  contentOf,
  canReshape,
  type CardShape,
  type EdgeData,
  type EdgeLine,
  emptyBoard,
  endsOf,
  facing,
  hasAspect,
  leaves,
  type Look,
  type Naming,
  hasAutoColour,
  newEdge,
  type NodeData,
  parseBoard,
  pickedColour,
  type Practice,
  rectOf,
  type Stage,
  type Tint,
  turned,
  uid,
} from './model'

const PREFIX = 'pizarra:board:'
const BACKUP = 'backup'
export type Backup = { pizarra: typeof BACKUP; version: 1; exportedAt: number; boards: Board[] }
const CURRENT = 'pizarra:current'
const ZONES_CARRY = 'pizarra:zones-carry'
const HISTORY_LIMIT = 100

type Snapshot = { nodes: BoardNode[]; edges: BoardEdge[]; aspects: Aspects; stages: Stage[]; look: Look }
export type BoardMeta = { id: string; name: string; updatedAt: number; count: number; stages: number }
export type SaveState = 'saved' | 'saving' | 'error'

type State = {
  boardId: string
  name: string
  nodes: BoardNode[]
  edges: BoardEdge[]
  aspects: Aspects
  stages: Stage[]
  look: Look
  practice: Practice
  /** How the tables of each layer end their names. */
  naming: Naming
  boards: BoardMeta[]
  past: Snapshot[]
  future: Snapshot[]
  save: SaveState
  /** Node or edge whose label is being typed on the canvas. */
  editing: string | null
  openAspect: AspectId | null
  /** A decision asked for from the checklist while there was nothing to write it on. */
  asked: AspectId | null
  /** Whether moving a zone also moves what is inside it. */
  zonesCarry: boolean
  /** What is being dragged is in line with something. */
  guides: Guide[]
  /** The way of the data through the selected component stands out. */
  following: boolean

  commit: (tag?: string) => void
  undo: () => void
  redo: () => void

  onNodesChange: OnNodesChange<BoardNode>
  onEdgesChange: OnEdgesChange<BoardEdge>
  /** `close` is how near something has to be to line up with it. */
  beginGesture: (kind: 'move' | 'resize', ids: string[], close?: number) => void
  endGesture: () => void

  addNode: (node: BoardNode, connect?: { from: string; as: 'source' | 'target'; side?: string | null }) => void
  connect: (c: Connection) => void
  /** Puts a new component in the middle of an arrow: what went from A to B now goes from A to it, and from it to B. */
  splitEdge: (edgeId: string, node: BoardNode) => boolean
  reconnect: (edgeId: string, c: Connection) => void
  patchNode: (id: string, patch: Partial<NodeData>, tag?: string) => void
  /** The same component drawn another way: nothing written in it is lost. */
  setShape: (ids: string[], shape: CardShape) => void
  /** Turns a component into another of the catalogue, with its arrows and what was written in it. */
  replace: (id: string, item: CatalogItem) => void
  /** Empty gives the cards back the colour of their kind. */
  setColour: (ids: string[], colour: Tint | '') => void
  patchEdge: (id: string, patch: Partial<EdgeData>, tag?: string) => void
  /** Changes several arrows in one undo step. */
  patchEdges: (ids: string[], patch: Partial<Pick<EdgeData, 'mode' | 'line'>>) => void
  turnEdge: (id: string) => void
  /** Draws every arrow the same way. */
  setLines: (line: EdgeLine) => void
  /** `target` is a node or an arrow; null is the whole design. */
  setAspect: (target: string | null, id: AspectId, value: AspectValue, tag?: string) => void
  /** Writes several options down in one undo step, next to what is already there. */
  addPicks: (target: string, picks: { aspect: AspectId; option: string }[]) => void
  /** The decisions that were copied from a component, an arrow or a zone, to be written on others. */
  copiedAspects: Aspects | null
  copyAspects: (id: string) => void
  /** On every one of these. A decision they already had gives way to the copied one; the rest stay. */
  pasteAspects: (ids: string[]) => void
  removeSelected: () => void
  select: (ids: string[]) => void
  selectAll: () => void
  /** What is selected, as the text that goes on the clipboard of the system. Null when there is nothing to copy. */
  copy: () => string | null
  /** With the text of the clipboard, when the browser hands it over. False when there was nothing of ours to paste. */
  paste: (text?: string) => boolean
  duplicate: () => void
  /**
   * The selection once more for each name, one below the other, with the name it is about replaced by the new one
   * in everything written on it. Says how many copies it made.
   */
  repeatFor: (from: string, names: string[]) => number
  /** The table of the next layer, connected to this one: silver after bronze, gold after silver. True when it was added. */
  addNextLayer: (id: string) => boolean
  setNaming: (patch: Partial<Naming>) => void
  arrange: (spacing: Spacing) => void
  /** Makes a node taller without adding an undo step: it follows from the text just written. */
  growTo: (id: string, height: number) => void
  align: (how: Align) => void

  setName: (name: string) => void
  setPractice: (patch: Partial<Practice>) => void
  setEditing: (id: string | null) => void
  setOpenAspect: (id: AspectId | null) => void
  setAsked: (asked: AspectId | null) => void
  setLook: (patch: Partial<Look>) => void
  toggleZonesCarry: () => void
  toggleFollowing: () => void

  /** Goes on with a copy of what is drawn, and keeps this as it is. */
  addStage: () => void
  openStage: (id: string) => void
  renameStage: (id: string, name: string) => void
  removeStage: (id: string) => void

  newBoard: () => void
  openBoard: (id: string) => void
  deleteBoard: (id: string) => void
  /** Opens a board from a file, or brings back every board of a backup. Says how many it added and how many were already here. */
  importBoard: (json: string) => { added: number; same: number }
}

/* ---------- storage ---------- */

function readFlag(key: string) {
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

function readBoard(id: string): Board | null {
  try {
    const raw = localStorage.getItem(PREFIX + id)
    return raw ? { ...parseBoard(JSON.parse(raw)), id } : null
  } catch {
    return null
  }
}

function listBoards(): BoardMeta[] {
  const out: BoardMeta[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(PREFIX)) continue
      const b = readBoard(key.slice(PREFIX.length))
      if (b) out.push({ id: b.id, name: b.name, updatedAt: b.updatedAt, count: b.nodes.length, stages: b.stages.length })
    }
  } catch {
    /* storage blocked: the board still works, it just is not kept */
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt)
}

export function toBoard(s: Pick<State, 'boardId' | 'name' | 'nodes' | 'edges' | 'aspects' | 'stages' | 'look' | 'practice' | 'naming'>): Board {
  // parseBoard keeps only the fields that belong in a file (no selection, no measurements).
  return parseBoard({
    id: s.boardId,
    name: s.name,
    updatedAt: Date.now(),
    nodes: s.nodes,
    edges: s.edges,
    aspects: s.aspects,
    stages: s.stages,
    look: s.look,
    practice: s.practice,
    naming: s.naming,
  })
}

/** Every board in one file. What is open goes as it is now, even if it could not be saved. */
export function toBackup(s: Parameters<typeof toBoard>[0]): Backup {
  const open = toBoard(s)
  const stored = listBoards().flatMap((m) => (m.id === open.id ? [] : (readBoard(m.id) ?? [])))
  // A board nobody has drawn or written on is not worth bringing back.
  const hasWork = (b: Board) => b.nodes.length > 0 || b.stages.length > 0 || !!b.practice.prompt || !!b.practice.notes
  return { pizarra: BACKUP, version: 1, exportedAt: Date.now(), boards: [open, ...stored].filter(hasWork) }
}

/** A board as text, without what tells one copy of it from another. */
const sameAs = (b: Board) => JSON.stringify({ ...b, id: '', updatedAt: 0 })

const setCurrent = (id: string) => {
  try {
    // Per tab first, so reloading one tab does not jump to the board open in another.
    sessionStorage.setItem(CURRENT, id)
    localStorage.setItem(CURRENT, id)
  } catch {
    /* same as above */
  }
}

function initialBoard(): Board {
  let id: string | null = null
  try {
    id = sessionStorage.getItem(CURRENT) ?? localStorage.getItem(CURRENT)
  } catch {
    /* same as above */
  }
  const latest = listBoards()[0]
  return (id && readBoard(id)) || (latest && readBoard(latest.id)) || emptyBoard()
}

const fromBoard = (b: Board) => ({
  boardId: b.id,
  name: b.name,
  nodes: b.nodes,
  edges: b.edges,
  aspects: b.aspects,
  stages: b.stages,
  look: b.look,
  practice: b.practice,
  naming: b.naming,
  past: [],
  future: [],
  guides: [],
  editing: null,
  save: 'saved' as SaveState,
})

/* ---------- state that never needs a render ---------- */

let lastTag: { tag: string; at: number } | null = null
/** `before` becomes the undo step once something really moves; a click with a shaky hand adds none. */
let gesture: { carried: Map<string, string>; before: Snapshot | null; close: number } | null = null
/** What the zones moved with the arrow keys carry, fixed for the whole run of key presses. */
let nudged = new Map<string, string>()
/** A drag was under way when the drawing changed under it: what is left of it must not move anything. */
let orphaned = false
const dropGesture = () => {
  if (gesture) orphaned = true
  gesture = null
}
/** What was copied last, here or in another tab, and how many times it has been pasted: each copy steps aside from the one before. */
let clipboard: { text: string; nodes: BoardNode[]; edges: BoardEdge[]; pastes: number } | null = null
const CLIP = 'clip'

/** The components and arrows in a text of the clipboard, or null when it is something else. */
function readClip(text: string): { nodes: BoardNode[]; edges: BoardEdge[] } | null {
  // Anything else that was copied is looked at too, and it can be long.
  if (!text.startsWith(`{"pizarra":"${CLIP}"`)) return null
  try {
    const raw = JSON.parse(text) as { nodes?: unknown; edges?: unknown }
    const { nodes, edges } = parseBoard({ nodes: raw.nodes, edges: raw.edges })
    return nodes.length ? { nodes, edges } : null
  } catch {
    return null
  }
}

const isSelected = (x: { selected?: boolean }) => !!x.selected
const deselect = <T extends { selected?: boolean }>(xs: T[]) =>
  xs.map((x) => (x.selected ? { ...x, selected: false } : x))

/** Which zone carries each node while the `moving` ones move. Nodes moving on their own are left out. */
function carriedBy(moving: string[], nodes: BoardNode[]) {
  const carried = contentOf(moving, nodes)
  for (const id of moving) carried.delete(id)
  return carried
}

/** Moves the carried nodes as far as whatever carries them. */
function carry(nodes: BoardNode[], carried: Map<string, string>, delta: Map<string, { dx: number; dy: number }>) {
  if (!carried.size) return nodes
  return nodes.map((n) => {
    const d = delta.get(carried.get(n.id) ?? '')
    return d ? { ...n, position: { x: n.position.x + d.dx, y: n.position.y + d.dy } } : n
  })
}

/** Where what is being dragged goes so that it lines up with what is around it. */
function aligned(to: Map<string, { x: number; y: number }>, carried: Map<string, string>, nodes: BoardNode[], close: number) {
  const moving = nodes.filter((n) => to.has(n.id))
  const zone = moving.some((n) => n.type === 'zone')
  const boxOf = (n: BoardNode) => {
    const r = rectOf(n)
    return { ...r, port: portY(n, r.height) }
  }
  const boxes = moving.map((n) => ({ ...boxOf(n), ...to.get(n.id)! }))
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const width = Math.max(...boxes.map((b) => b.x + b.width)) - x
  const height = Math.max(...boxes.map((b) => b.y + b.height)) - y
  const others = nodes.filter((n) => !to.has(n.id) && !carried.has(n.id) && (n.type === 'zone') === zone).map(boxOf)
  return lineUp({ x, y, width, height, port: boxes.length === 1 ? boxes[0]!.port : height / 2 }, others, close)
}

/** The open stage put away, as it is kept while another one is open. */
const putAway = (s: Pick<State, 'nodes' | 'edges' | 'stages'>): Stage[] =>
  s.stages.map((o) =>
    // Its size is left out: how the board is shown can have changed by the time it comes back.
    o.content ? o : { ...o, content: { nodes: deselect(s.nodes).map(({ measured: _, dragging: __, ...n }) => n), edges: deselect(s.edges) } },
  )

function cloneInto(src: { nodes: BoardNode[]; edges: BoardEdge[] }, times: number) {
  // A copied zone goes beside the original: on top of it, nobody could tell whose content is whose.
  const rects = src.nodes.map(rectOf)
  const beside = src.nodes.some((n) => n.type === 'zone')
  const width = Math.max(...rects.map((r) => r.x + r.width)) - Math.min(...rects.map((r) => r.x))
  const dx = times * (beside ? width + 32 : 32)
  const dy = beside ? 0 : times * 32
  const ids = new Map(src.nodes.map((n) => [n.id, uid()]))
  return {
    nodes: src.nodes.map((n) => ({
      ...structuredClone(n),
      id: ids.get(n.id)!,
      selected: true,
      position: { x: n.position.x + dx, y: n.position.y + dy },
    })),
    edges: src.edges.map((e) => ({
      ...structuredClone(e),
      id: uid(),
      selected: false,
      source: ids.get(e.source)!,
      target: ids.get(e.target)!,
    })),
  }
}

/** A new arrow has right angles, except on a board where all of them are curved. */
const usualLine = (edges: BoardEdge[]): EdgeLine =>
  edges.length && edges.every((e) => e.data!.line === 'curved') ? 'curved' : 'elbow'

export const useBoard = create<State>((set, get) => {
  const snapshot = (): Snapshot => ({ nodes: get().nodes, edges: get().edges, aspects: get().aspects, stages: get().stages, look: get().look })

  /** Taking hold of something keeps the text that was being written: that is a step of its own, before the drag. */
  const keptBeforeGesture = () => {
    if (gesture?.before) gesture.before = snapshot()
  }

  const selection = () => {
    const nodes = get().nodes.filter(isSelected)
    const ids = new Set(nodes.map((n) => n.id))
    return { nodes, edges: get().edges.filter((e) => ids.has(e.source) && ids.has(e.target)) }
  }

  const insert = (extra: { nodes: BoardNode[]; edges: BoardEdge[] }) => {
    get().commit()
    set((s) => ({
      nodes: [...deselect(s.nodes), ...extra.nodes],
      edges: [...deselect(s.edges), ...extra.edges],
    }))
  }

  const travel = (from: 'past' | 'future', to: 'past' | 'future') => {
    const target = get()[from].at(-1)
    if (!target) return
    lastTag = null
    dropGesture()
    const now = snapshot()
    set((s) => ({ ...target, [from]: s[from].slice(0, -1), [to]: [...s[to], now], editing: null, guides: [] }) as Partial<State>)
  }

  const switchTo = (b: Board) => {
    const { nodes, stages, practice } = get()
    const { count, size, peak } = practice.volume
    const hasWork = nodes.length > 0 || stages.length > 0 || practice.prompt || practice.notes || count || size || peak
    if (!flushSave() && hasWork && !exported)
      throw new Error(t('This board could not be saved, so it stays open. Export it as JSON or delete another board first.'))
    cancelSave()
    dirty = false
    lastTag = null
    dropGesture()
    setCurrent(b.id)
    set({ ...fromBoard(b), openAspect: null, asked: null, following: false })
  }

  /** Opens a stage among these, where all of them have been put away. */
  const enter = (id: string, stages: Stage[]) => {
    const target = stages.find((s) => s.id === id)?.content
    if (!target) return
    lastTag = null
    dropGesture()
    set({ ...target, stages: stages.map((s) => (s.id === id ? { ...s, content: null } : s)), editing: null, guides: [] })
  }

  return {
    ...fromBoard(initialBoard()),
    boards: listBoards(),
    openAspect: null,
    asked: null,
    zonesCarry: readFlag(ZONES_CARRY),
    following: false,

    commit: (tag) => {
      const now = Date.now()
      const same = tag && lastTag?.tag === tag && now - lastTag.at < 1500
      lastTag = tag ? { tag, at: now } : null
      if (same) return
      set((s) => ({ past: [...s.past, snapshot()].slice(-HISTORY_LIMIT), future: [] }))
    },
    undo: () => travel('past', 'future'),
    redo: () => travel('future', 'past'),

    onNodesChange: (all) => {
      const { nodes } = get()
      const changes = orphaned ? new NodeChangeset<BoardNode>([...all].filter((c) => c.type !== 'position')) : all
      const byId = new Map(nodes.map((n) => [n.id, n]))
      const list = [...changes]
      // The library drops a drag whose nodes are deleted, without saying that it ended.
      if (list.some((c) => c.type === 'remove')) gesture = null
      const to = new Map(list.flatMap((c) => (c.type === 'position' && c.position && byId.has(c.id) ? [[c.id, c.position] as const] : [])))
      if (gesture?.close && to.size && get().look.guides) {
        const { dx, dy, guides } = aligned(to, gesture.carried, nodes, gesture.close)
        for (const [id, p] of to) to.set(id, { x: p.x + dx, y: p.y + dy })
        // The last change says that it is no longer being dragged.
        const dragging = list.some((c) => c.type === 'position' && c.dragging)
        if (dragging || get().guides.length) set({ guides: dragging ? guides : [] })
      }
      const moved = [...to].flatMap(([id, p]) => {
        const old = byId.get(id)!
        const dx = p.x - old.position.x
        const dy = p.y - old.position.y
        return dx || dy ? [{ id, dx, dy }] : []
      })

      const resized = list.some((c) => c.type === 'dimensions' && c.setAttributes)
      if (gesture?.before && (moved.length || resized)) {
        const { before } = gesture
        gesture.before = null
        lastTag = null
        set((s) => ({ past: [...s.past, before].slice(-HISTORY_LIMIT), future: [] }))
      }
      // Arrow keys move nodes without a drag.
      if (moved.length && !gesture) {
        const ids = moved.map((m) => m.id)
        const { past } = get()
        get().commit(`nudge:${ids.join()}`)
        if (get().past !== past) nudged = get().zonesCarry ? carriedBy(ids, nodes) : new Map()
      }

      const next = changes.applyTo(nodes).map((n) => {
        const p = to.get(n.id)
        return p && (p.x !== n.position.x || p.y !== n.position.y) ? { ...n, position: p } : n
      })
      const carried = gesture ? gesture.carried : nudged
      set({ nodes: moved.length ? carry(next, carried, new Map(moved.map((m) => [m.id, m]))) : next })
    },
    onEdgesChange: (changes) => set((s) => ({ edges: changes.applyTo(s.edges) })),

    beginGesture: (kind, ids, close = 0) => {
      orphaned = false
      gesture = { before: snapshot(), close: kind === 'move' ? close : 0, carried: kind === 'move' && get().zonesCarry ? carriedBy(ids, get().nodes) : new Map() }
    },
    endGesture: () => {
      // The library sends one last position change after the drag ends.
      const ended = gesture
      if (get().guides.length) set({ guides: [] })
      setTimeout(() => {
        if (gesture === ended) gesture = null
        orphaned = false
      })
    },

    addNode: (node, link) => {
      get().commit()
      set((s) => {
        const edges = deselect(s.edges)
        if (link && node.type !== 'zone') {
          edges.push(
            newEdge(
              link.as === 'source'
                ? { source: link.from, target: node.id, sourceHandle: link.side, targetHandle: facing(link.side) }
                : { source: node.id, target: link.from },
              usualLine(s.edges),
            ),
          )
        }
        return {
          nodes: [...deselect(s.nodes), { ...node, selected: true }],
          edges,
          editing: node.id,
        }
      })
    },
    splitEdge: (edgeId, node) => {
      const { nodes, edges } = get()
      const edge = edges.find((e) => e.id === edgeId)
      if (!edge || node.type === 'zone' || node.type === 'note') return false
      const across = (side: unknown) => (side === 'left' ? 'right' : facing(side))
      // Between two that stand in a row it joins the row, instead of bending the arrow where it was let go of.
      const [from, to] = [edge.source, edge.target].map((id) => nodes.find((n) => n.id === id))
      const level = (n: BoardNode) => n.position.y + portY(n, rectOf(n).height)
      const flat = ['left', 'right'].includes(leaves(edge.sourceHandle)) && ['left', 'right'].includes(arrives(edge.targetHandle))
      const inRow = from && to && flat && Math.abs(level(from) - level(to)) < 24
      const placed = inRow ? { ...node, position: { x: node.position.x, y: Math.round(level(from) - portY(node, rectOf(node).height)) } } : node
      get().commit()
      const first = { ...edge, target: placed.id, targetHandle: across(leaves(edge.sourceHandle)), selected: false }
      const second: BoardEdge = {
        ...newEdge({ source: placed.id, target: edge.target, sourceHandle: across(arrives(edge.targetHandle)), targetHandle: edge.targetHandle }, edge.data?.line),
        data: { label: '', mode: edge.data?.mode ?? 'batch', line: edge.data?.line ?? 'elbow', aspects: {} },
      }
      set((s) => ({
        nodes: [...deselect(s.nodes), { ...placed, selected: true }],
        edges: [...deselect(s.edges).map((e) => (e.id === edgeId ? first : e)), second],
        editing: placed.id,
      }))
      return true
    },
    connect: (c) => {
      const ends = endsOf(c)
      if (ends.source === ends.target) return
      const same = get().edges.find((e) => e.source === ends.source && e.target === ends.target)
      // There is one arrow per direction between two components: drawing it again from other sides moves it.
      if (same) get().reconnect(same.id, c)
      else {
        get().commit()
        set((s) => ({ edges: [...s.edges, newEdge(ends, usualLine(s.edges))] }))
      }
    },
    reconnect: (edgeId, c) => {
      const ends = endsOf(c)
      const { edges } = get()
      const old = edges.find((e) => e.id === edgeId)
      const clash = edges.some((e) => e.id !== edgeId && e.source === ends.source && e.target === ends.target)
      if (!old || ends.source === ends.target || clash) return
      if (JSON.stringify(endsOf(old)) === JSON.stringify(ends)) return
      get().commit()
      set((s) => ({ edges: s.edges.map((e) => (e.id === edgeId ? { ...e, ...ends } : e)) }))
    },
    patchNode: (id, patch, tag) => {
      get().commit(tag && `${id}:${tag}`)
      set((s) => ({ nodes: s.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)) }))
      keptBeforeGesture()
    },
    setShape: (ids, shape) => {
      const change = (n: BoardNode) => ids.includes(n.id) && canReshape(n.data) && n.type !== shape
      if (!get().nodes.some(change)) return
      get().commit()
      set((s) => ({ nodes: s.nodes.map((n) => (change(n) ? reshape(n, shape, get().look) : n)) }))
    },
    replace: (id, item) => {
      const node = get().nodes.find((n) => n.id === id)
      if (!node || !differs(node.data, item)) return
      get().commit()
      set((s) => ({ nodes: s.nodes.map((n) => (n.id === id ? replaced(n, item, s.look) : n)), editing: null }))
    },
    setColour: (ids, colour) => {
      const change = new Set(
        get().nodes.filter((n) => ids.includes(n.id) && pickedColour(n.data) !== colour && (colour || hasAutoColour(n.data))).map((n) => n.id),
      )
      if (!change.size) return
      get().commit()
      set((s) => ({
        nodes: s.nodes.map((n) =>
          change.has(n.id) ? { ...n, data: { ...n.data, ...(hasAutoColour(n.data) ? { colour } : { tint: colour || n.data.tint }) } } : n,
        ),
      }))
    },
    patchEdge: (id, patch, tag) => {
      get().commit(tag && `${id}:${tag}`)
      set((s) => ({
        edges: s.edges.map((e) => (e.id === id ? { ...e, data: { ...e.data!, ...patch } } : e)),
      }))
      keptBeforeGesture()
    },
    patchEdges: (ids, patch) => {
      const keys = Object.keys(patch) as (keyof typeof patch)[]
      const change = (e: BoardEdge) => ids.includes(e.id) && keys.some((k) => e.data![k] !== patch[k])
      if (!get().edges.some(change)) return
      get().commit()
      set((s) => ({ edges: s.edges.map((e) => (change(e) ? { ...e, data: { ...e.data!, ...patch } } : e)) }))
    },
    turnEdge: (id) => {
      const edge = get().edges.find((e) => e.id === id)
      if (!edge || !canTurn(edge, get().edges)) return
      get().commit()
      set((s) => ({ edges: s.edges.map((e) => (e.id === id ? turned(e) : e)) }))
    },
    setLines: (line) => {
      if (get().edges.every((e) => e.data!.line === line)) return
      get().commit()
      set((s) => ({ edges: s.edges.map((e) => (e.data!.line === line ? e : { ...e, data: { ...e.data!, line } })) }))
    },
    setAspect: (target, id, value, tag) => {
      get().commit(tag && `${target ?? 'board'}:${id}:${tag}`)
      const write = (a: Aspects): Aspects => {
        const { [id]: _old, ...rest } = a
        return hasAspect(value) || value.note ? { ...rest, [id]: value } : rest
      }
      set((s) =>
        target === null
          ? { aspects: write(s.aspects) }
          : {
              nodes: s.nodes.map((n) =>
                n.id === target ? { ...n, data: { ...n.data, aspects: write(n.data.aspects) } } : n,
              ),
              edges: s.edges.map((e) =>
                e.id === target ? { ...e, data: { ...e.data!, aspects: write(e.data!.aspects) } } : e,
              ),
            },
      )
    },
    addPicks: (target, picks) => {
      if (!picks.length) return
      get().commit()
      const write = (a: Aspects): Aspects => {
        const next = { ...a }
        for (const { aspect, option } of picks) {
          const had = next[aspect] ?? { picks: [], note: '' }
          if (!had.picks.includes(option)) next[aspect] = { ...had, picks: [...had.picks, option] }
        }
        return next
      }
      set((s) => ({
        nodes: s.nodes.map((n) => (n.id === target ? { ...n, data: { ...n.data, aspects: write(n.data.aspects) } } : n)),
        edges: s.edges.map((e) => (e.id === target ? { ...e, data: { ...e.data!, aspects: write(e.data!.aspects) } } : e)),
      }))
    },
    copiedAspects: null,
    copyAspects: (id) => {
      const from = [...get().nodes, ...get().edges].find((x) => x.id === id)
      const aspects = cleanAspects(from?.data?.aspects)
      if (Object.keys(aspects).length) set({ copiedAspects: aspects })
    },
    pasteAspects: (ids) => {
      const copied = get().copiedAspects
      const onto = new Set(ids)
      const takes = (x: BoardNode | BoardEdge) => onto.has(x.id) && !(x.type === 'note') && JSON.stringify({ ...x.data!.aspects, ...copied }) !== JSON.stringify(x.data!.aspects)
      if (!copied || ![...get().nodes, ...get().edges].some(takes)) return
      get().commit()
      set((s) => ({
        nodes: s.nodes.map((n) => (takes(n) ? { ...n, data: { ...n.data, aspects: { ...n.data.aspects, ...structuredClone(copied) } } } : n)),
        edges: s.edges.map((e) => (takes(e) ? { ...e, data: { ...e.data!, aspects: { ...e.data!.aspects, ...structuredClone(copied) } } } : e)),
      }))
    },
    removeSelected: () => {
      const { nodes, edges } = get()
      const gone = new Set(nodes.filter(isSelected).map((n) => n.id))
      if (!gone.size && !edges.some(isSelected)) return
      get().commit()
      gesture = null
      set({
        nodes: nodes.filter((n) => !gone.has(n.id)),
        edges: edges.filter((e) => !e.selected && !gone.has(e.source) && !gone.has(e.target)),
        editing: null,
      })
    },
    select: (ids) =>
      set((s) => ({
        nodes: s.nodes.map((n) => (!!n.selected === ids.includes(n.id) ? n : { ...n, selected: ids.includes(n.id) })),
        edges: s.edges.map((e) => (!!e.selected === ids.includes(e.id) ? e : { ...e, selected: ids.includes(e.id) })),
      })),
    selectAll: () =>
      set((s) => ({ nodes: s.nodes.map((n) => ({ ...n, selected: true })), edges: s.edges.map((e) => ({ ...e, selected: true })) })),
    copy: () => {
      const s = selection()
      if (!s.nodes.length) return null
      // Only what belongs in a file, as when a board is saved.
      const { nodes, edges } = parseBoard(s)
      const text = JSON.stringify({ pizarra: CLIP, nodes, edges })
      clipboard = { text, nodes, edges, pastes: 0 }
      return text
    },
    paste: (text) => {
      if (text !== undefined && text !== clipboard?.text) {
        const clip = readClip(text)
        // Something else was copied since, here or in another program: that is not for the board.
        if (!clip) return false
        clipboard = { text, ...clip, pastes: 0 }
      }
      if (!clipboard) return false
      clipboard.pastes++
      insert(cloneInto(clipboard, clipboard.pastes))
      return true
    },
    duplicate: () => {
      const s = selection()
      if (s.nodes.length) insert(cloneInto(s, 1))
    },
    repeatFor: (from, names) => {
      const src = selection()
      if (!src.nodes.length || !from.trim() || !names.length) return 0
      const rects = src.nodes.map(rectOf)
      const height = Math.max(...rects.map((r) => r.y + r.height)) - Math.min(...rects.map((r) => r.y))
      const copies = names.map((name, i) => {
        const ids = new Map(src.nodes.map((n) => [n.id, uid()]))
        const dy = (i + 1) * (Math.round(height) + 56)
        return {
          nodes: src.nodes.map((n) => ({
            ...renamedNode(structuredClone(n), from, name),
            id: ids.get(n.id)!,
            selected: true,
            position: { x: n.position.x, y: n.position.y + dy },
          })),
          edges: src.edges.map((e) => ({
            ...renamedEdge(structuredClone(e), from, name),
            id: uid(),
            selected: false,
            source: ids.get(e.source)!,
            target: ids.get(e.target)!,
          })),
        }
      })
      insert({ nodes: copies.flatMap((c) => c.nodes), edges: copies.flatMap((c) => c.edges) })
      return copies.length
    },
    addNextLayer: (id) => {
      const { nodes, naming } = get()
      const from = nodes.find((n) => n.id === id)
      const next = from && nextTable(from, nodes, naming)
      if (!next) return false
      // Its name is left ready to be written over: for gold it is often another.
      get().addNode(next, { from: id, as: 'source', side: 'right' })
      return true
    },
    setNaming: (patch) => set((s) => ({ naming: { ...s.naming, ...patch } })),
    arrange: (spacing) => {
      if (!get().nodes.length) return
      get().commit()
      set((s) => ({
        nodes: arrange(s.nodes, s.edges, spacing, s.look),
        // Everything now goes from left to right, also what was turned around.
        edges: s.edges.map((e) =>
          e.sourceHandle === 'left' || e.targetHandle === 'right'
            ? {
                ...e,
                sourceHandle: e.sourceHandle === 'left' ? 'right' : e.sourceHandle,
                targetHandle: e.targetHandle === 'right' ? 'left' : e.targetHandle,
              }
            : e,
        ),
      }))
    },
    growTo: (id, height) =>
      set((s) => ({
        nodes: s.nodes.map((n) => {
          if (n.id !== id) return n
          // After a resize the library can write down less than what is drawn, and nothing would measure it again.
          // When the height does change it has to find that out by itself, or it would not move the ports.
          if (n.height === height && n.measured && n.measured.height !== height) return { ...n, measured: { ...n.measured, height } }
          return { ...n, height }
        }),
      })),
    align: (how) => {
      const { nodes, zonesCarry } = get()
      const picked = new Set(nodes.filter(isSelected).map((n) => n.id))
      const outermost = () => {
        const inside = contentOf(picked, nodes)
        return new Set([...picked].filter((id) => !inside.has(id)))
      }
      let ids = outermost()
      // Dragging a selection inside a zone picks the zone too, but what is inside is what gets lined up.
      while (ids.size === 1 && picked.size > 1) {
        for (const id of ids) picked.delete(id)
        ids = outermost()
      }
      if (ids.size < 2) return
      get().commit()
      const next = align(nodes, ids, how)
      const carried = new Map([...contentOf(ids, nodes)].filter(([id]) => zonesCarry || picked.has(id)))
      const delta = new Map(
        next.map((n, i) => [n.id, { dx: n.position.x - nodes[i]!.position.x, dy: n.position.y - nodes[i]!.position.y }]),
      )
      set({ nodes: carry(next, carried, delta) })
    },

    setName: (name) => set({ name }),
    setPractice: (patch) => set((s) => ({ practice: { ...s.practice, ...patch } })),
    setEditing: (editing) => set({ editing }),
    setOpenAspect: (openAspect) => set({ openAspect }),
    setAsked: (asked) => set({ asked }),
    setLook: (patch) => {
      const { look } = get()
      if ((Object.keys(patch) as (keyof Look)[]).every((k) => patch[k] === look[k])) return
      get().commit()
      set({ look: { ...look, ...patch } })
    },
    toggleZonesCarry: () => {
      lastTag = null
      const zonesCarry = !get().zonesCarry
      set({ zonesCarry })
      try {
        localStorage.setItem(ZONES_CARRY, String(zonesCarry))
      } catch {
        /* it still applies until the page is closed */
      }
    },

    toggleFollowing: () => set((s) => ({ following: !s.following })),

    addStage: () => {
      const { stages, nodes } = get()
      if (!nodes.length) return
      get().commit()
      const all = putAway({ ...get(), stages: stages.length ? stages : [{ id: uid(), name: t('Stage {n}', { n: 1 }), content: null }] })
      const from = stages.length ? stages.findIndex((s) => !s.content) : 0
      const taken = new Set(all.map((s) => s.name))
      let n = all.length + 1
      while (taken.has(t('Stage {n}', { n }))) n++
      const added = { id: uid(), name: t('Stage {n}', { n }), content: structuredClone(all[from]!.content) }
      enter(added.id, [...all.slice(0, from + 1), added, ...all.slice(from + 1)])
    },
    openStage: (id) => {
      if (get().stages.some((s) => s.id === id && s.content)) enter(id, putAway(get()))
    },
    renameStage: (id, name) => {
      const old = get().stages.find((s) => s.id === id)
      if (!old || !name.trim() || old.name === name.trim()) return
      get().commit()
      set((s) => ({ stages: s.stages.map((o) => (o.id === id ? { ...o, name: name.trim() } : o)) }))
    },
    removeStage: (id) => {
      const { stages } = get()
      const at = stages.findIndex((s) => s.id === id)
      if (at < 0) return
      get().commit()
      const rest = stages.filter((s) => s.id !== id)
      // The one before it takes its place.
      if (!stages[at]!.content) enter(rest[Math.max(0, at - 1)]!.id, rest)
      if (get().stages.length > rest.length) set({ stages: rest })
      if (get().stages.length === 1) set({ stages: [] })
    },

    newBoard: () => {
      switchTo(emptyBoard())
      saveNow()
    },
    openBoard: (id) => {
      if (id === get().boardId) return
      const b = readBoard(id)
      if (b) switchTo(b)
      else set({ boards: listBoards() })
    },
    deleteBoard: (id) => {
      const current = id === get().boardId
      if (current) {
        cancelSave()
        dirty = false
      }
      try {
        localStorage.removeItem(PREFIX + id)
      } catch {
        /* nothing was stored */
      }
      const boards = listBoards()
      set({ boards })
      if (!current) {
        // There may be room now for what did not fit before.
        flushSave()
        return
      }
      const next = boards[0] && readBoard(boards[0].id)
      switchTo(next || emptyBoard())
      if (!next) saveNow()
    },
    importBoard: (json) => {
      let raw: unknown
      try {
        raw = JSON.parse(json)
      } catch {
        throw new Error(t('This file is not valid JSON.'))
      }
      const file = raw as Partial<Backup> | null
      if (file?.pizarra !== BACKUP || !Array.isArray(file.boards)) {
        // A new id, so importing an old copy never overwrites the board it came from.
        switchTo({ ...parseBoard(raw), id: uid() })
        saveNow()
        return { added: 1, same: 0 }
      }
      const boards = file.boards.flatMap((b) => {
        try {
          return [parseBoard(b)]
        } catch {
          return []
        }
      })
      if (!boards.length) throw new Error(t('This backup has no boards in it.'))
      // What is open has to be in storage to be told from the ones that come.
      flushSave()
      const here = new Set(listBoards().flatMap((m) => readBoard(m.id) ?? []).map(sameAs))
      const fresh = boards.filter((b) => !here.has(sameAs(b)))
      let added = 0
      let latest: Board | null = null
      for (const b of fresh) {
        // New ids here too: a board changed since the backup stays, next to how it was then.
        const copy = { ...b, id: uid() }
        try {
          localStorage.setItem(PREFIX + copy.id, JSON.stringify(copy))
        } catch {
          set({ boards: listBoards() })
          throw new Error(t("Only {added} of {all} boards fit in this browser's storage. Delete some boards and import the backup again.", { added, all: fresh.length }))
        }
        added++
        if (!latest || copy.updatedAt > latest.updatedAt) latest = copy
      }
      set({ boards: listBoards() })
      // With nothing drawn here, the backup is what one came for.
      const { nodes, stages } = get()
      if (latest && !nodes.length && !stages.length) {
        const empty = get().boardId
        switchTo(latest)
        get().deleteBoard(empty)
      }
      return { added, same: boards.length - fresh.length }
    },
  }
})

/* ---------- autosave ---------- */

let timer: ReturnType<typeof setTimeout> | null = null
/** There are changes that are not in storage. Stays true when a save fails, so the next chance retries. */
let dirty = false
/** The board was downloaded as it is now, so it can be closed even if it could not be saved. */
let exported = false
export const markExported = () => {
  exported = true
}

function cancelSave() {
  if (timer) clearTimeout(timer)
  timer = null
}

/** Selecting or measuring a node also produces new node objects; neither is worth a save. */
function sameContent(a: State, b: State) {
  if (a.aspects !== b.aspects || a.look !== b.look || a.stages !== b.stages || a.practice !== b.practice || a.naming !== b.naming || a.name !== b.name) return false
  if (a.nodes !== b.nodes) {
    if (a.nodes.length !== b.nodes.length) return false
    const same = a.nodes.every((n, i) => {
      const o = b.nodes[i]!
      return (
        n.id === o.id &&
        n.type === o.type &&
        n.data === o.data &&
        n.position.x === o.position.x &&
        n.position.y === o.position.y &&
        n.width === o.width &&
        n.height === o.height
      )
    })
    if (!same) return false
  }
  if (a.edges === b.edges) return true
  return (
    a.edges.length === b.edges.length &&
    a.edges.every((e, i) => {
      const o = b.edges[i]!
      return (
        e.id === o.id &&
        e.data === o.data &&
        e.source === o.source &&
        e.target === o.target &&
        e.sourceHandle === o.sourceHandle &&
        e.targetHandle === o.targetHandle
      )
    })
  )
}

/** Asks the browser, once, not to clear the boards by itself when the disk runs short. */
let keeping = false
function keepStorage() {
  if (keeping) return
  keeping = true
  try {
    void navigator.storage?.persist?.().catch(() => {})
  } catch {
    /* an old browser: nothing changes */
  }
}

function saveNow(): boolean {
  cancelSave()
  const board = toBoard(useBoard.getState())
  try {
    localStorage.setItem(PREFIX + board.id, JSON.stringify(board))
    dirty = false
    if (board.nodes.length) keepStorage()
    setCurrent(board.id)
    useBoard.setState({ save: 'saved', boards: listBoards() })
  } catch {
    dirty = true
    useBoard.setState({ save: 'error' })
  }
  return !dirty
}

/** The same board with another of its stages open. */
function withOpen(b: Board, id: string | undefined): Board {
  const target = b.stages.find((s) => s.id === id)?.content
  return target ? { ...b, ...target, stages: putAway(b).map((s) => (s.id === id ? { ...s, content: null } : s)) } : b
}

/** Saves what is pending. False when it could not. */
export function flushSave(): boolean {
  return dirty ? saveNow() : true
}

useBoard.subscribe((s, prev) => {
  if (s.boardId !== prev.boardId || sameContent(s, prev)) return
  cancelSave()
  dirty = true
  exported = false
  timer = setTimeout(saveNow, 400)
  if (s.save !== 'saving') useBoard.setState({ save: 'saving' })
})

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushSave)
  // If its component is gone, the library does not say that the drag has ended.
  for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => setTimeout(() => (orphaned = false)))
  window.addEventListener('beforeunload', (e) => {
    if (!flushSave() && !exported) e.preventDefault()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSave()
  })
  // Another tab saved: take its version if it is this board and nothing is pending here.
  window.addEventListener('storage', (e) => {
    if (!e.key?.startsWith(PREFIX)) return
    const s = useBoard.getState()
    const saved = e.key === PREFIX + s.boardId && e.newValue && !dirty && !gesture ? readBoard(s.boardId) : null
    useBoard.setState({ boards: listBoards() })
    // Each tab stays on its own stage, and if the other one has only looked at another, nothing changes here.
    const fresh = saved && withOpen(saved, s.stages.find((o) => !o.content)?.id)
    const text = (b: Board) => JSON.stringify({ ...parseBoard(b), updatedAt: 0 })
    if (fresh && text(fresh) !== text(toBoard(s))) {
      useBoard.setState(fromBoard(fresh))
      cancelSave()
      dirty = false
      useBoard.setState({ save: 'saved' })
    }
  })
}
