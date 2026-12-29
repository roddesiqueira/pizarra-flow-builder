import { NodeChangeset, type Position } from '@xyflow/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SHORTCUTS } from './App'
import { ES } from './es'
import { setLanguage } from './i18n'
import { PROMPTS } from './prompts'
import { EXAMPLES } from './examples'
import { boardMarkdown } from './document'
import { elbowAround, elbowPoints, type Rect } from './elbow'
import { ICON_CHOICES, NAMED } from './icons'
import { arrange } from './layout'
import {
  type AspectId, ASPECTS, type BoardEdge, type BoardNode, CATALOG, catalog, contentOf, KEY_KINDS, KIND_NAMES, createNode, emptyBoard, newEdge, parentZones, parseBoard, usualNaming,
  drawnColour, layerOf, legendOf, parseColumns, rectOf, searchCatalog, stackZones, colourOf, pickedColour,
} from './model'
import { lineUp } from './guides'
import { keys } from './keys'
import { alternatives, dataAs, differs } from './replace'
import { ABOUT, NOUNS, reviewBoard } from './review'
import { type Arrow, route, routeAll } from './route'
import { flushSave, toBackup, toBoard, useBoard } from './store'
import { layerIn, nameIn, nextTable } from './layers'
import { commonName, namesIn, renamed } from './repeat'
import { suggestionsFor } from './suggest'
import { emptyVolume, readNumber, volumeOf, withVolume } from './volume'
import { litZone, traceOf, zonesInOrder } from './walk'

const at = (kind: BoardNode['data']['kind'], id: string, x: number, y: number, size?: { width: number; height: number }) => ({
  ...createNode({ kind, label: id }, { x, y }),
  id,
  ...size,
})
const link = (source: string, target: string): BoardEdge => ({
  ...newEdge({ source, target }), id: `${source}-${target}`,
})
const s = () => useBoard.getState()
const pos = (id: string) => s().nodes.find((n) => n.id === id)!.position

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  s().newBoard()
  if (s().zonesCarry) s().toggleZonesCarry()
})

describe('files', () => {
  it('keeps the descriptions of every shape, line breaks included', () => {
    const text = '- one\n- two\n\nfour'
    const nodes = (['source', 'transform', 'box', 'zone'] as const).map((kind, i) => at(kind, kind, i * 300, 0))
    for (const n of nodes) n.data.text = text
    const back = parseBoard(JSON.parse(JSON.stringify({ ...emptyBoard('A'), nodes })))
    expect(back.nodes.map((n) => n.data.text)).toEqual([text, text, text, text])
  })

  it('survives a round trip', () => {
    const board = { ...emptyBoard('A'), nodes: [at('source', 'a', 1, 2), at('zone', 'z', 0, 0)], edges: [] as BoardEdge[] }
    board.nodes[0]!.data.aspects = { schedule: { picks: ['Daily'], note: '02:00' } }
    const back = parseBoard(JSON.parse(JSON.stringify(board)))
    expect(back.nodes).toEqual(board.nodes)
  })
  it('rejects other files and repairs broken boards', () => {
    expect(() => parseBoard([])).toThrow()
    expect(() => parseBoard({ hello: 1 })).toThrow()
    const b = parseBoard({
      nodes: [{ id: 'a', position: { x: 'no' }, data: { kind: 'nope', aspects: { bogus: 1 } } }, { id: 'a' }, null, { id: 'b' }],
      edges: [link('a', 'b'), link('a', 'b'), link('a', 'ghost'), link('a', 'a'), 7],
    })
    expect(b.nodes.map((n) => n.id)).toEqual(['a', 'b'])
    expect(b.nodes[0]!.position).toEqual({ x: 0, y: 0 })
    expect(b.edges).toHaveLength(1)
  })
  it('never saves the selection', () => {
    s().addNode(at('source', 'a', 0, 0))
    expect(toBoard(s()).nodes[0]).not.toHaveProperty('selected')
  })
})

describe('storage', () => {
  it('autosaves, switches and deletes boards', () => {
    s().addNode(at('source', 'a', 0, 0))
    const first = s().boardId
    s().newBoard()
    expect(s().nodes).toHaveLength(0)
    s().openBoard(first)
    expect(s().nodes.map((n) => n.id)).toEqual(['a'])
    s().deleteBoard(first)
    vi.runAllTimers()
    expect(s().boardId).not.toBe(first)
    expect(localStorage.getItem(`pizarra:board:${first}`)).toBeNull()
  })
  it('reports when the browser refuses to save', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    s().addNode(at('source', 'a', 0, 0))
    vi.advanceTimersByTime(500)
    expect(s().save).toBe('error')
    spy.mockRestore()
  })
  it('keeps the board open when it cannot be saved, and saves it once there is room', () => {
    const old = s().boardId
    s().addNode(at('source', 'old', 0, 0))
    s().newBoard()
    const real = Storage.prototype.setItem
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
      if (localStorage.getItem(`pizarra:board:${old}`)) throw new Error('quota')
      real.call(this, k, v)
    })
    s().addNode(at('source', 'mine', 0, 0))
    vi.advanceTimersByTime(500)
    expect(() => s().newBoard()).toThrow(/could not be saved/)
    expect(() => s().openBoard(old)).toThrow(/could not be saved/)
    expect(s().nodes.map((n) => n.id)).toEqual(['mine'])
    expect(flushSave()).toBe(false)
    s().deleteBoard(old)
    expect(s().save).toBe('saved')
    expect(localStorage.getItem(`pizarra:board:${s().boardId}`)).toContain('mine')
    spy.mockRestore()
  })
  it('does not write a deleted board back', () => {
    const id = s().boardId
    s().addNode(at('source', 'a', 0, 0))
    s().deleteBoard(id)
    vi.runAllTimers()
    expect(localStorage.getItem(`pizarra:board:${id}`)).toBeNull()
  })
  it('does not save just because something was selected', () => {
    s().addNode(at('source', 'a', 0, 0))
    vi.advanceTimersByTime(500)
    s().select([])
    expect(s().save).toBe('saved')
  })
  it('imports a copy instead of overwriting', () => {
    s().addNode(at('source', 'a', 0, 0))
    const id = s().boardId
    s().importBoard(JSON.stringify(toBoard(s())))
    expect(s().boardId).not.toBe(id)
    expect(s().boards).toHaveLength(2)
  })
})

describe('a backup', () => {
  const drawn = (name: string, label: string) => {
    s().newBoard()
    s().setName(name)
    s().addNode(at('source', label, 0, 0))
    flushSave()
  }
  const text = () => JSON.stringify(toBackup(s()))

  it('has every board with something on it, the open one as it is now', () => {
    drawn('One', 'a')
    drawn('Two', 'b')
    s().addNode(at('storage', 'not saved yet', 300, 0))
    const names = toBackup(s()).boards.map((b) => [b.name, b.nodes.length])
    // Not the empty one every test starts with.
    expect(names).toEqual([['Two', 2], ['One', 1]])
    // Or the next test would find it saved on its way out.
    flushSave()
  })

  it('brings the boards back where there are none, and opens the latest', () => {
    drawn('One', 'a')
    drawn('Two', 'b')
    const file = text()
    localStorage.clear()
    s().newBoard()
    expect(s().importBoard(file)).toEqual({ added: 2, same: 0 })
    expect(s().boards.map((b) => b.name).sort()).toEqual(['One', 'Two'])
    expect(s().name).toBe('Two')
    expect(s().nodes).toHaveLength(1)
  })

  it('adds only what is not here already, and never overwrites a board changed since', () => {
    drawn('One', 'a')
    drawn('Two', 'b')
    const file = text()
    expect(s().importBoard(file)).toEqual({ added: 0, same: 2 })
    s().addNode(at('storage', 'later', 300, 0))
    flushSave()
    expect(s().importBoard(file)).toEqual({ added: 1, same: 1 })
    expect(s().boards.filter((b) => b.count).map((b) => [b.name, b.count]).sort()).toEqual([['One', 1], ['Two', 1], ['Two', 2]])
    // It stays on what was being drawn.
    expect(s().nodes).toHaveLength(2)
  })

  it('skips what is not a board, and says so when nothing is', () => {
    drawn('One', 'a')
    const file = JSON.parse(text())
    localStorage.clear()
    s().newBoard()
    expect(s().importBoard(JSON.stringify({ ...file, boards: [7, { hello: 1 }, ...file.boards] }))).toEqual({ added: 1, same: 0 })
    expect(() => s().importBoard(JSON.stringify({ ...file, boards: [7] }))).toThrow('no boards')
  })

  it('says how many fitted when the storage fills up', () => {
    drawn('One', 'a')
    drawn('Two', 'b')
    const file = text()
    localStorage.clear()
    s().newBoard()
    flushSave()
    const real = Storage.prototype.setItem
    let writes = 0
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k.startsWith('pizarra:board:') && ++writes > 1) throw new Error('full')
      real.call(this, k, v)
    })
    expect(() => s().importBoard(file)).toThrow('Only 1 of 2')
    spy.mockRestore()
    expect(s().boards.filter((b) => b.count).length).toBe(1)
  })
})

describe('the design as a document', () => {
  const design = () => {
    const zone = { ...at('zone', 'Lake_house', 0, 0, { width: 900, height: 300 }) }
    Object.assign(zone.data, { label: 'Lake_house', sub: 'Databricks', text: 'One copy.', aspects: { alerting: { picks: ['Page on-call'], note: '' } } })
    const table = at('storage', 'bronze.orders', 400, 40)
    Object.assign(table.data, { sub: 'Bronze · raw', text: 'Kept as it\narrives.', columns: 'order_id bigint pk\nstatus text', aspects: { load: { picks: ['Append'], note: 'hourly' } } })
    const note = { ...at('note', 'n', 0, 400) }
    note.data.label = 'Refunds up to 90 days'
    const flow = { ...link('shop | db', 'bronze.orders'), data: { label: 'CDC', mode: 'stream' as const, line: 'elbow' as const, aspects: { delivery: { picks: ['At least once'], note: '' } } } }
    return parseBoard({
      ...emptyBoard('Orders'),
      nodes: [zone, at('source', 'shop | db', -300, 40), table, at('consumer', 'Finance', 700, 40), note],
      edges: [flow, link('bronze.orders', 'Finance')],
      practice: { prompt: 'Design it.\nBoth audiences.', notes: 'Volume: 2M a day', minutes: 45, volume: { count: '2M', per: 'day', size: '1', unit: 'KB', peak: '' } },
    })
  }

  it('says what there is, zone by zone, with what was decided on each piece', () => {
    const md = boardMarkdown(design())
    expect(md.startsWith('# Orders\n')).toBe(true)
    expect(md).toContain('## Prompt\n\n> Design it.\n> Both audiences.')
    expect(md).toContain('| Events | 23.1/s |')
    expect(md).toContain('### Lake_house (Databricks)\n\nOne copy.\n\nFor everything inside this zone: **Alerting:** Page on-call')
    expect(md).toContain('- **bronze.orders** (Storage · Bronze · raw)\n  Kept as it  \n  arrives.\n  - Columns: `order_id bigint PK`, `status text`\n  - Load strategy: Append, hourly')
    // What is in no zone comes after the zones.
    expect(md.indexOf('### Outside the zones')).toBeGreaterThan(md.indexOf('### Lake_house'))
    expect(md).toContain('- **shop \\| db** (Source)')
    expect(md).toContain('## Notes on the board\n\n- Refunds up to 90 days')
  })

  it('lists the arrows in a table that what is written cannot break', () => {
    const md = boardMarkdown(design())
    expect(md).toContain('| shop \\| db | bronze.orders | Streaming | CDC | Delivery: At least once |')
    expect(md).toContain('| bronze.orders | Finance | Batch | – | – |')
  })

  it('ends with the checklist, and names what each missing decision is missing on', () => {
    const md = boardMarkdown(design())
    expect(md).toContain('- [x] Every source reaches a consumer')
    expect(md).toContain('- [ ] Freshness – 0 of 1 consumer (missing: Finance)')
    expect(md).toContain('- [x] Load strategy – 1 of 1 store')
    expect(md).toContain('- [x] Alerting')
  })

  it('is about the open stage, and has little to say of an empty board', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addStage()
    s().addNode(at('storage', 'only here', 300, 0))
    const md = boardMarkdown(toBoard(s()))
    expect(md).toContain('_Stage: Stage 2_')
    expect(md).toContain('**only here**')
    expect(md).toContain('Other stages of this board: Stage 1.')
    expect(boardMarkdown(emptyBoard('Nothing yet'))).toBe('# Nothing yet\n')
  })
})

describe('editing', () => {
  it('undoes and redoes, joining keystrokes into one step', () => {
    s().addNode(at('source', 'a', 0, 0))
    for (const label of ['o', 'or', 'ord']) s().patchNode('a', { label }, 'label')
    s().undo()
    expect(s().nodes[0]!.data.label).toBe('a')
    s().redo()
    expect(s().nodes[0]!.data.label).toBe('ord')
    s().undo()
    s().undo()
    expect(s().nodes).toHaveLength(0)
  })
  const dragZone = (id: string, x: number, y: number) => {
    s().beginGesture('move', [id])
    s().onNodesChange(new NodeChangeset<BoardNode>([{ type: 'position', id, position: { x, y }, dragging: true }]))
    s().endGesture()
    vi.runAllTimers()
  }
  const nudge = (id: string, x: number) =>
    s().onNodesChange(new NodeChangeset<BoardNode>([{ type: 'position', id, position: { x, y: 0 }, dragging: false }]))
  it('keeps redo after a drag that moves nothing, and adds one step for one that does', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('source', 'b', 0, 200))
    s().undo()
    const { past } = s()
    s().beginGesture('move', ['a'])
    s().endGesture()
    vi.runAllTimers()
    expect([s().past, s().future.length]).toEqual([past, 1])
    dragZone('a', 80, 0)
    expect([s().past.length, s().future.length]).toEqual([past.length + 1, 0])
    s().undo()
    expect(pos('a')).toEqual({ x: 0, y: 0 })
  })
  it('gives arrow keys their own undo step after a drag cut short by a deletion', () => {
    s().addNode(at('source', 'b', 0, 0))
    s().addNode(at('source', 'a', 0, 200))
    s().beginGesture('move', ['a'])
    s().removeSelected()
    const steps = s().past.length
    nudge('b', 8)
    expect(s().past.length).toBe(steps + 1)
  })
  it('does not sweep up what a zone passes over with the arrow keys', () => {
    s().toggleZonesCarry()
    s().addNode(at('zone', 'z', 0, 0, { width: 300, height: 300 }))
    s().addNode(at('source', 'in', 40, 100))
    s().addNode(at('source', 'out', 400, 100))
    for (let x = 8; x <= 480; x += 8) nudge('z', x)
    expect([pos('in').x, pos('out').x]).toEqual([520, 400])
  })
  it('puts a copied zone beside the original', () => {
    s().addNode(at('zone', 'z', 0, 0, { width: 300, height: 300 }))
    s().addNode(at('source', 'in', 40, 100))
    s().select(['z', 'in'])
    s().duplicate()
    const parents = parentZones(s().nodes)
    const copy = s().nodes.find((n) => n.type === 'zone' && n.id !== 'z')!
    expect(parents.get('in')).toBe('z')
    expect([...parents.values()].filter((p) => p === copy.id)).toHaveLength(1)
  })
  it('lines up without stacking, and zones take their content only when asked', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('source', 'b', 0, 100))
    s().select(['a', 'b'])
    s().align('row')
    const [a, b] = ['a', 'b'].map((id) => rectOf(s().nodes.find((n) => n.id === id)!))
    expect(a!.y).toBe(b!.y)
    expect(b!.x).toBeGreaterThanOrEqual(a!.x + a!.width)

    s().addNode(at('zone', 'z', 0, 400, { width: 300, height: 300 }))
    s().addNode(at('source', 'in', 40, 500))
    s().addNode(at('zone', 'y', 600, 800, { width: 300, height: 300 }))
    s().select(['z', 'y'])
    s().align('row')
    expect([pos('z').y, pos('in').y]).toEqual([600, 500])
    s().undo()
    s().toggleZonesCarry()
    s().align('row')
    expect([pos('z').y, pos('in').y]).toEqual([600, 700])
  })
  it('lines up what is inside a zone when the zone is selected with it', () => {
    s().addNode(at('zone', 'z', 0, 0, { width: 600, height: 400 }))
    s().addNode(at('source', 'a', 40, 80))
    s().addNode(at('source', 'b', 300, 200))
    s().select(['z', 'a', 'b'])
    s().align('row')
    expect([pos('z').y, pos('a').y, pos('b').y]).toEqual([0, 140, 140])
  })
  it('moves a zone alone unless told otherwise', () => {
    s().addNode(at('zone', 'z', 0, 0, { width: 400, height: 300 }))
    s().addNode(at('source', 'in', 50, 50))
    dragZone('z', 100, 0)
    expect(pos('in')).toEqual({ x: 50, y: 50 })
  })
  it('keeps overlapping zones independent, and gives a shared node to one of them only', () => {
    s().toggleZonesCarry()
    s().addNode(at('zone', 'big', 0, 0, { width: 500, height: 400 }))
    s().addNode(at('zone', 'small', 200, 100, { width: 400, height: 200 }))
    s().addNode(at('zone', 'nested', 20, 20, { width: 150, height: 100 }))
    s().addNode(at('source', 'shared', 250, 150))
    dragZone('big', 10, 0)
    expect([pos('small').x, pos('shared').x, pos('nested').x]).toEqual([200, 250, 30])
    dragZone('small', 210, 100)
    expect([pos('big').x, pos('shared').x]).toEqual([10, 260])
  })
  it('moves what is inside a zone together with it', () => {
    s().toggleZonesCarry()
    s().addNode(at('zone', 'z', 0, 0, { width: 400, height: 300 }))
    s().addNode(at('source', 'in', 50, 50))
    s().addNode(at('source', 'out', 900, 50))
    s().beginGesture('move', ['z'])
    for (const x of [10, 20])
      s().onNodesChange(new NodeChangeset<BoardNode>([{ type: 'position', id: 'z', position: { x, y: 5 }, dragging: true }]))
    s().endGesture()
    vi.runAllTimers()
    expect(pos('in')).toEqual({ x: 70, y: 55 })
    expect(pos('out')).toEqual({ x: 900, y: 50 })
    s().undo()
    expect(pos('in')).toEqual({ x: 50, y: 50 })
    expect(pos('z')).toEqual({ x: 0, y: 0 })
  })
  it('does not drag the content along when a zone is resized from its corner', () => {
    s().toggleZonesCarry()
    s().addNode(at('zone', 'z', 0, 0, { width: 400, height: 300 }))
    s().addNode(at('source', 'in', 150, 150))
    s().beginGesture('resize', ['z'])
    s().onNodesChange(new NodeChangeset<BoardNode>([{ type: 'position', id: 'z', position: { x: 40, y: 40 } }]))
    expect(pos('in')).toEqual({ x: 150, y: 150 })
  })
  it('connects once, and removes arrows with their node', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('storage', 'b', 300, 0), { from: 'a', as: 'source' })
    s().connect({ source: 'a', target: 'b', sourceHandle: null, targetHandle: null })
    s().connect({ source: 'a', target: 'a', sourceHandle: null, targetHandle: null })
    expect(s().edges).toHaveLength(1)
    s().select(['b'])
    s().removeSelected()
    expect(s().edges).toHaveLength(0)
    s().undo()
    expect(s().edges).toHaveLength(1)
  })
  it('lets arrows leave and arrive at the top and at the bottom', () => {
    const ends = () => s().edges.map((e) => [e.source, e.sourceHandle, e.target, e.targetHandle].join(' '))
    s().addNode(at('quality', 'a', 0, 0))
    s().addNode(at('queue', 'b', 0, 300), { from: 'a', as: 'source', side: 'bottom' })
    s().addNode(at('transform', 'c', 0, -300), { from: 'a', as: 'source', side: 'top' })
    expect(ends()).toEqual(['a bottom b top', 'a top c bottom'])
    expect(toBoard(s()).edges.map((e) => e.sourceHandle)).toEqual(['bottom', 'top'])
    // Drawn again from another side it moves, keeping what it says; drawn just the same it is not a change.
    s().patchEdge(s().edges[0]!.id, { label: 'rejected' })
    s().connect({ source: 'a', target: 'b', sourceHandle: 'right', targetHandle: 'left' })
    expect(ends()[0]).toBe('a right b left')
    expect(s().edges[0]!.data!.label).toBe('rejected')
    const { past } = s()
    s().connect({ source: 'a', target: 'b', sourceHandle: 'right', targetHandle: 'left' })
    s().reconnect(s().edges[0]!.id, { source: 'a', target: 'b', sourceHandle: 'right', targetHandle: 'left' })
    expect(s().past).toBe(past)
    s().reconnect(s().edges[0]!.id, { source: 'a', target: 'b', sourceHandle: 'right', targetHandle: 'top' })
    expect(ends()[0]).toBe('a right b top')
    s().undo()
    expect(ends()[0]).toBe('a right b left')
  })
  it('saves an arrow that only changed sides', () => {
    s().addNode(at('quality', 'a', 0, 0))
    s().addNode(at('queue', 'b', 0, 300), { from: 'a', as: 'source' })
    flushSave()
    s().connect({ source: 'a', target: 'b', sourceHandle: 'bottom', targetHandle: 'top' })
    expect(s().save).toBe('saving')
    flushSave()
    expect(JSON.parse(localStorage.getItem(`pizarra:board:${s().boardId}`)!).edges[0]).toMatchObject({ sourceHandle: 'bottom', targetHandle: 'top' })
  })
  it('draws arrows curved, one or all, and goes on that way', () => {
    const lines = () => s().edges.map((e) => e.data!.line)
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('storage', 'b', 300, 0), { from: 'a', as: 'source' })
    s().addNode(at('storage', 'c', 600, 0), { from: 'b', as: 'source' })
    s().patchEdge(s().edges[0]!.id, { line: 'curved' })
    expect(lines()).toEqual(['curved', 'elbow'])
    s().connect({ source: 'a', target: 'c', sourceHandle: null, targetHandle: null })
    expect(lines()).toEqual(['curved', 'elbow', 'elbow'])
    s().setLines('curved')
    s().addNode(at('storage', 'd', 900, 0), { from: 'c', as: 'source' })
    expect(toBoard(s()).edges.map((e) => e.data!.line)).toEqual(Array(4).fill('curved'))
    s().undo()
    s().undo()
    expect(lines()).toEqual(['curved', 'elbow', 'elbow'])
    expect(parseBoard({ nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ source: 'a', target: 'b' }] }).edges[0]!.data!.line).toBe('elbow')
  })
  it('turns an arrow around over the same line, and a tidy board goes from left to right again', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('transform', 'b', 400, 0))
    s().connect({ source: 'a', target: 'b', sourceHandle: 'right', targetHandle: 'left' })
    const id = s().edges[0]!.id
    s().patchEdge(id, { label: 'orders' })
    const ends = () => toBoard(s()).edges.map((e) => [e.source, e.sourceHandle, e.target, e.targetHandle].join(' '))
    s().turnEdge(id)
    expect(ends()).toEqual(['b left a right'])
    expect(s().edges[0]).toMatchObject({ id, data: { label: 'orders' } })
    s().turnEdge(id)
    expect(ends()).toEqual(['a right b left'])
    s().undo()
    expect(ends()).toEqual(['b left a right'])
    s().arrange('compact')
    expect(ends()).toEqual(['b right a left'])
    const x = (n: string) => s().nodes.find((o) => o.id === n)!.position.x
    expect(x('b')).toBeLessThan(x('a'))
    s().undo()
    expect(ends()).toEqual(['b left a right'])
    // With one in each direction, turning either would leave two alike.
    s().connect({ source: 'a', target: 'b', sourceHandle: 'top', targetHandle: 'top' })
    const { edges, past } = s()
    s().turnEdge(id)
    expect(s().edges).toBe(edges)
    expect(s().past).toBe(past)
  })
  it('colours any component, one or several at once, and gives cards back their own colour', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('transform', 'b', 300, 0))
    s().addNode(at('zone', 'z', 0, 300))
    const colours = () => s().nodes.map((n) => pickedColour(n.data))
    expect(colours()).toEqual(['', '', 'grey'])
    s().setColour(['a'], 'green')
    expect(colours()).toEqual(['green', '', 'grey'])
    s().setColour(['a', 'b', 'z'], 'pink')
    expect(colours()).toEqual(['pink', 'pink', 'pink'])
    expect(toBoard(s()).nodes.map((n) => pickedColour(n.data))).toEqual(['pink', 'pink', 'pink'])
    // Asking for what is already there is not a step to undo.
    const { past } = s()
    s().setColour(['a', 'b', 'z'], 'pink')
    expect(s().past).toBe(past)
    s().setColour(['a', 'b', 'z'], '')
    expect(colours()).toEqual(['', '', 'pink'])
    s().undo()
    s().undo()
    expect(colours()).toEqual(['green', '', 'grey'])
  })
  it('draws the picked colour over the one of the layer, and keeps older boards as they looked', () => {
    const bronze = { kind: 'storage' as const, label: 'bronze.orders' }
    expect(colourOf(bronze)).toBe('kind-storage layer-bronze')
    expect(colourOf({ ...bronze, colour: 'green' })).toBe('kind-storage tint-green')
    const read = (data: object) => parseBoard({ nodes: [{ id: 'a', data }], edges: [] }).nodes[0]!.data
    expect(read({ kind: 'source', tint: 'amber' }).colour).toBe('')
    expect(read({ kind: 'source', colour: 'nope' }).colour).toBe('')
    expect(read({ kind: 'source', colour: 'gold' }).colour).toBe('gold')
  })
  it('opens arrows without sides, or with wrong ones, from right to left', () => {
    const raw = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ source: 'a', target: 'b', sourceHandle: 'middle', targetHandle: 7 }] }
    expect(parseBoard(raw).edges[0]).toMatchObject({ sourceHandle: 'right', targetHandle: 'left' })
  })
  it('keeps the decisions of an arrow on that arrow', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('storage', 'b', 400, 0))
    s().connect({ source: 'a', target: 'b', sourceHandle: null, targetHandle: null })
    const id = s().edges[0]!.id
    const daily = { picks: ['Daily'], note: '' }
    s().setAspect(id, 'schedule', daily)
    expect(s().edges[0]!.data!.aspects).toEqual({ schedule: daily })
    expect(s().aspects).toEqual({})
    expect(s().nodes.every((n) => !Object.keys(n.data.aspects).length)).toBe(true)
    // Relabelling keeps them, they reach the file, and the checklist knows which arrow has them.
    s().patchEdge(id, { label: 'orders', mode: 'stream' })
    expect(toBoard(s()).edges[0]!.data).toEqual({ label: 'orders', mode: 'stream', line: 'elbow', aspects: { schedule: daily } })
    expect(reviewBoard(s().nodes, s().edges, {}).find((c) => c.id === 'schedule')).toMatchObject({ ok: true, nodeIds: [], edgeIds: [id] })
    s().select([id])
    expect(s().edges[0]!.selected).toBe(true)
    s().selectAll()
    s().duplicate()
    expect(s().edges[1]!.data!.aspects).toEqual({ schedule: daily })
    s().undo()
    s().undo()
    s().undo()
    expect(s().edges[0]!.data!.aspects).toEqual({})
  })
  it('opens arrows saved before they had decisions, and never lets one share the id of a node', () => {
    const old = { id: 'a', source: 'a', target: 'b', data: { label: 'x', mode: 'batch' } }
    const [e] = parseBoard({ nodes: [{ id: 'a' }, { id: 'b' }], edges: [old] }).edges
    expect(e!.data!.aspects).toEqual({})
    expect(e!.id).not.toBe('a')
  })
  it('duplicates a selection with its inner arrows only', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('storage', 'b', 300, 0), { from: 'a', as: 'source' })
    s().addNode(at('consumer', 'c', 600, 0), { from: 'b', as: 'source' })
    s().select(['a', 'b'])
    s().duplicate()
    expect(s().nodes).toHaveLength(5)
    expect(s().edges).toHaveLength(3)
    expect(new Set(s().nodes.map((n) => n.id)).size).toBe(5)
  })
})

describe('layout', () => {
  const overlap = (a: BoardNode, b: BoardNode) => {
    const p = rectOf(a)
    const q = rectOf(b)
    return p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height
  }
  it('keeps every node in its own zone, and nothing on top of anything else', () => {
    const nodes = [
      at('zone', 'outer', 0, 0, { width: 900, height: 600 }),
      at('zone', 'inner', 20, 60, { width: 300, height: 300 }),
      at('source', 'a', 60, 120),
      at('transform', 'b', 60, 200),
      at('storage', 'c', 600, 200),
      at('queue', 'd', 1200, 0),
      at('consumer', 'e', 1200, 300),
      at('zone', 'empty', 0, 900, { width: 300, height: 200 }),
    ]
    nodes[0]!.data.text = 'A long description. '.repeat(20)
    const edges = [link('a', 'b'), link('b', 'c'), link('d', 'a'), link('c', 'e'), link('e', 'd')]
    const before = parentZones(nodes)
    const after = arrange(nodes, edges, 'compact')
    expect(parentZones(after)).toEqual(before)
    for (const [i, a] of after.entries())
      for (const b of after.slice(i + 1)) {
        const nested = [a, b].some((z, k) => z.type === 'zone' && contentOf([z.id], after).has([b, a][k]!.id))
        if (!nested) expect(overlap(a, b), `${a.id} / ${b.id}`).toBe(false)
      }
  })
})

describe('layout around text', () => {
  const decided = (n: BoardNode) => {
    for (const a of ASPECTS.slice(0, 4)) n.data.aspects[a.id] = { picks: [a.options[0]!], note: '' }
    return n
  }
  it('leaves room for the decisions of boxes and zones', () => {
    const boxes = arrange([decided(at('box', 'a', 0, 0)), at('box', 'b', 0, 300)], [], 'compact')
    const [a, b] = boxes.map(rectOf)
    expect(b!.y - (a!.y + a!.height)).toBeGreaterThan(32 + 60)
    const place = (z: BoardNode) => {
      const [zone, inner] = arrange([z, at('source', 'in', 40, 100)], [], 'compact')
      return inner!.position.y - zone!.position.y
    }
    const zone = () => at('zone', 'z', 0, 0, { width: 400, height: 300 })
    expect(place(decided(zone())) - place(zone())).toBeGreaterThan(60)
    // 30 of padding, the empty title, the frame of the list and four lines of 19.
    const unnamed = decided(zone())
    unnamed.data.label = ''
    expect(place(unnamed)).toBeGreaterThanOrEqual(30 + 16 + 20 + 4 * 19)
  })
  it('does not open a huge gap for a long arrow label', () => {
    const e = { ...link('a', 'b'), data: { label: 'x'.repeat(300), mode: 'batch' as const, line: 'curved' as const, aspects: {} } }
    const [a, b] = arrange([at('source', 'a', 0, 0), at('storage', 'b', 500, 0)], [e], 'compact').map(rectOf)
    expect(b!.x - (a!.x + a!.width)).toBeLessThan(400)
  })
  it('makes room for the decisions written on an arrow, also while they are hidden', () => {
    const e = link('a', 'b')
    e.data!.aspects = { schedule: { picks: ['Every 15 minutes', 'Triggered'], note: '' } }
    const gap = (show: boolean) => {
      const [a, b] = arrange([at('source', 'a', 0, 0), at('storage', 'b', 0, 0)], [e], 'compact', { columns: true, decisions: show, details: true }).map(rectOf)
      return b!.x - (a!.x + a!.width)
    }
    expect(gap(true)).toBeGreaterThanOrEqual(180)
    expect(gap(false)).toBe(gap(true))
  })
  const down = (source: string, target: string) => ({ ...link(source, target), sourceHandle: 'bottom', targetHandle: 'top' })
  const place = (nodes: BoardNode[], edges: BoardEdge[]) => new Map(arrange(nodes, edges, 'compact').map((n) => [n.id, rectOf(n)]))
  const centre = (r: { x: number; width: number }) => r.x + r.width / 2
  it('stacks what is joined by upright arrows and keeps the flow in line', () => {
    const nodes = [at('source', 'a', 0, 0), at('quality', 'q', 0, 0), at('storage', 'b', 0, 0), at('queue', 'dlq', 0, 0)]
    const r = place(nodes, [link('a', 'q'), link('q', 'b'), down('q', 'dlq')])
    expect(centre(r.get('dlq')!)).toBe(centre(r.get('q')!))
    expect(r.get('dlq')!.y).toBeGreaterThan(r.get('q')!.y + r.get('q')!.height + 40)
    expect(r.get('a')!.y).toBe(r.get('q')!.y)
    expect(r.get('b')!.y).toBe(r.get('q')!.y)
    // Upwards, it is the other way round.
    const up = { ...link('q', 'dlq'), sourceHandle: 'top', targetHandle: 'bottom' }
    const u = place(nodes, [link('a', 'q'), link('q', 'b'), up])
    expect(u.get('dlq')!.y + u.get('dlq')!.height).toBeLessThan(u.get('q')!.y)
    expect(u.get('a')!.y).toBe(u.get('q')!.y)
  })
  it('puts an orchestrator above the steps it runs without breaking their order', () => {
    const nodes = ['o', 'a', 'b', 'c'].map((id) => at('transform', id, 0, 0))
    const r = place(nodes, [down('o', 'b'), down('o', 'a'), down('o', 'c'), link('a', 'b'), link('b', 'c')])
    const [o, a, b, c] = ['o', 'a', 'b', 'c'].map((id) => r.get(id)!)
    expect(new Set([a!.y, b!.y, c!.y]).size).toBe(1)
    expect(a!.x + a!.width).toBeLessThan(b!.x)
    expect(b!.x + b!.width).toBeLessThan(c!.x)
    expect(o!.y + o!.height).toBeLessThan(a!.y)
  })
  it('keeps the arrows of parallel steps clear of each other', () => {
    const nodes = ['o', 'a', 'b', 'x'].map((id) => at('transform', id, 0, 0))
    const r = place(nodes, [down('o', 'a'), down('o', 'b'), link('a', 'x'), link('b', 'x')])
    const [high, low] = [r.get('a')!, r.get('b')!].sort((p, q) => p.y - q.y)
    expect(low!.y).toBeGreaterThan(high!.y + high!.height)
    expect(r.get('x')!.x).toBeGreaterThan(Math.max(high!.x + high!.width, low!.x + low!.width))
  })
  it('keeps the flow in line even if what hangs from it was added first', () => {
    const nodes = ['dlq', 'a', 'q', 'b', 'r'].map((id) => at('transform', id, 0, 0))
    const r = place(nodes, [link('a', 'q'), link('q', 'b'), down('q', 'dlq'), link('dlq', 'r')])
    expect(r.get('a')!.y).toBe(r.get('q')!.y)
  })
  it('leaves room for the label of an arrow that bends or comes back', () => {
    const say = (e: BoardEdge) => ({ ...e, data: { ...e.data!, label: 'rejected rows' } })
    const port = (r: { x: number; y: number; width: number; height: number }, side: unknown) =>
      side === 'top' || side === 'bottom'
        ? { x: r.x + r.width / 2, y: side === 'top' ? r.y : r.y + r.height }
        : { x: side === 'left' ? r.x : r.x + r.width, y: r.y + 28 }
    const pairs = [['right', 'top'], ['right', 'bottom'], ['bottom', 'left'], ['top', 'left']]
    for (const line of ['curved', 'elbow'] as const)
      for (const [sourceHandle, targetHandle] of pairs) {
       for (const back of [false, true]) {
        const [source, target] = back ? ['b', 'a'] : ['a', 'b']
        const e = say({ ...link(source, target), sourceHandle, targetHandle })
        const r = place([at('transform', 'a', 0, 0), at('transform', 'b', 0, 0)], back ? [link('a', 'b'), e] : [e])
        const from = port(r.get(source)!, sourceHandle)
        const to = port(r.get(target)!, targetHandle)
        const [, x] = route({ sourceX: from.x, sourceY: from.y, targetX: to.x, targetY: to.y, sourcePosition: sourceHandle as Position, targetPosition: targetHandle as Position }, line, { source: r.get(source)!, target: r.get(target)! })
        expect(x - 45, `${line} ${sourceHandle} ${targetHandle}`).toBeGreaterThan(r.get('a')!.x + r.get('a')!.width)
        expect(x + 45, `${line} ${sourceHandle} ${targetHandle}`).toBeLessThan(r.get('b')!.x)
       }
      }
    const back = place([at('transform', 'a', 0, 0), at('transform', 'b', 0, 0)], [link('a', 'b'), say(down('b', 'a'))])
    expect(back.get('b')!.x - back.get('a')!.x - back.get('a')!.width).toBeGreaterThan(90)
  })
  it('goes around its own two cards with right angles, from any side to any side', () => {
    const a = { x: 0, y: 0, width: 190, height: 56 }
    const sides = ['left', 'right', 'top', 'bottom'] as Position[]
    // Ports stick out of the card a little.
    const port = (r: typeof a, side: Position) => ({
      x: side === 'left' ? r.x - 2.5 : side === 'right' ? r.x + r.width + 2.5 : r.x + r.width / 2,
      y: side === 'top' ? r.y - 2.5 : side === 'bottom' ? r.y + r.height + 2.5 : r.y + 28,
      side,
      card: r,
    })
    const spots: [number, number][] = []
    for (let x = -480; x <= 480; x += 40) for (let y = -300; y <= 300; y += 25) spots.push([x, y])
    // And close to each other, on every side.
    for (const gap of [6, 7, 8, 11.5, 16, 24])
      for (const slide of [-150, -60.3, 0, 20, 70])
        spots.push([190 + gap, slide], [-120 - gap, slide], [slide, 56 + gap], [slide, -140 - gap])
    const wrong: string[] = []
    for (const [x, y] of spots) {
      const b = { x, y, width: 120, height: 140 }
      if (x < 190 + 5 && x + 120 > -5 && y < 56 + 5 && y + 140 > -5) continue
      for (const from of sides)
        for (const to of sides) {
          const points = elbowPoints(port(a, from), port(b, to))
          const lines = points.slice(1).map((p, i) => [points[i]!, p] as const)
          const name = `${from} to ${to} at ${x},${y}`
          if (points.length > 2 && lines.some(([q, p]) => p.x !== q.x && p.y !== q.y)) wrong.push(`slanted: ${name}`)
          for (const r of [a, b])
            if (lines.some(([q, p]) => Math.min(p.x, q.x) < r.x + r.width && Math.max(p.x, q.x) > r.x && Math.min(p.y, q.y) < r.y + r.height && Math.max(p.y, q.y) > r.y))
              wrong.push(`through a card: ${name}`)
        }
    }
    expect(wrong).toEqual([])
    // In a narrow gap it turns in the middle, without a hook.
    const near = { x: 206, y: -160, width: 120, height: 140 }
    expect(elbowPoints(port(a, 'right' as Position), port(near, 'bottom' as Position)).length).toBeLessThanOrEqual(5)
  })
  it('keeps the line and the place of the label when an arrow is turned around', () => {
    const a = { x: 0, y: 0, width: 190, height: 56 }
    const sides = ['left', 'right', 'top', 'bottom'] as Position[]
    const port = (r: typeof a, side: Position) => ({
      x: side === 'left' ? r.x : side === 'right' ? r.x + r.width : r.x + r.width / 2,
      y: side === 'top' ? r.y : side === 'bottom' ? r.y + r.height : r.y + 28,
    })
    const draw = (from: typeof a, f: Position, to: typeof a, t: Position, line: 'elbow' | 'curved') => {
      const [p, q] = [port(from, f), port(to, t)]
      const ends = { sourceX: p.x, sourceY: p.y, targetX: q.x, targetY: q.y, sourcePosition: f, targetPosition: t }
      const [path, x, y] = route(ends, line, { source: from, target: to })
      const n = path.match(/-?[\d.]+(?:e-?\d+)?/g)!.map((v) => Math.round(Number(v) * 10) / 10 + 0)
      return { points: n.flatMap((v, i) => (i % 2 ? [] : [`${v},${n[i + 1]}`])), x: Math.round(x), y: Math.round(y) }
    }
    const wrong: string[] = []
    for (let x = -408; x <= 408; x += 68)
      for (let y = -208; y <= 208; y += 52) {
        const b = { x, y, width: 120, height: 92 }
        if (x < 200 && x + 120 > -10 && y < 66 && y + 92 > -10) continue
        for (const f of sides)
          for (const t of sides)
            for (const line of ['elbow', 'curved'] as const) {
              const there = draw(a, f, b, t, line)
              const back = draw(b, t, a, f, line)
              const same = back.points.reverse().join(' ') === there.points.join(' ') && Math.abs(back.x - there.x) < 2 && Math.abs(back.y - there.y) < 2
              if (!same) wrong.push(`${line}, ${f} to ${t} at ${x},${y}`)
            }
      }
    expect(wrong).toEqual([])
  })
  it('takes a curved arrow around the cards when it uses the same side of both', () => {
    const a = { x: 0, y: 0, width: 190, height: 56 }
    const b = { x: 400, y: 0, width: 190, height: 56 }
    for (const side of ['left', 'right'] as Position[]) {
      const x = (r: typeof a) => (side === 'left' ? r.x : r.x + r.width)
      const ends = { sourceX: x(a), sourceY: 28, targetX: x(b), targetY: 28, sourcePosition: side, targetPosition: side }
      const [, lx, ly] = route(ends, 'curved', { source: a, target: b })
      for (const r of [a, b]) expect(lx > r.x && lx < r.x + r.width && ly > r.y && ly < r.y + r.height).toBe(false)
    }
  })
  it('never piles things up, whatever sides the arrows use', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    let seed = 7
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n
    for (let round = 0; round < 200; round++) {
      const nodes = ids.map((id) => at('source', id, 0, 0))
      const edges = Array.from({ length: 7 }, () => [ids[random(6)]!, ids[random(6)]!] as const)
        .filter(([a, b]) => a !== b)
        .map(([a, b]) => ({ ...link(a, b), sourceHandle: ['right', 'top', 'bottom'][random(3)]!, targetHandle: ['left', 'top', 'bottom'][random(3)]! }))
      const rects = arrange(nodes, edges, 'compact').map(rectOf)
      rects.forEach((p, i) =>
        rects.slice(i + 1).forEach((q) =>
          expect(p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height).toBe(false),
        ),
      )
    }
  })
  it('keeps the room for a label when another arrow joins the same two zones', () => {
    const nodes = [
      at('zone', 'z1', 0, 0, { width: 300, height: 300 }), at('source', 'a', 20, 60), at('source', 'b', 20, 180),
      at('zone', 'z2', 500, 0, { width: 300, height: 300 }), at('storage', 'c', 520, 60), at('storage', 'd', 520, 180),
    ]
    const e = link('a', 'c')
    e.data!.aspects = { schedule: { picks: ['Every 15 minutes', 'Triggered'], note: '' } }
    for (const edges of [[e, link('b', 'd')], [link('b', 'd'), e]]) {
      const after = arrange(nodes, edges, 'compact').map(rectOf)
      expect(after[3]!.x - (after[0]!.x + after[0]!.width)).toBeGreaterThanOrEqual(180)
    }
  })
  it('keeps the decisions of arrows that meet from covering each other', () => {
    const nodes = [at('source', 'a', 0, 0), ...['b', 'c', 'd'].map((id, i) => at('storage', id, 500, i * 100))]
    const five = Object.fromEntries(ASPECTS.slice(0, 5).map((a) => [a.id, { picks: [a.options[0]!], note: '' }]))
    for (const spacing of ['compact', 'roomy'] as const)
      for (const flip of [false, true]) {
        const edges = ['b', 'c', 'd'].map((id) => {
          const e = flip ? link(id, 'a') : link('a', id)
          return { ...e, data: { ...e.data!, aspects: five } }
        })
        const ys = arrange(nodes, edges, spacing).slice(1).map((n) => n.position.y).sort((p, q) => p - q)
        // Labels are halfway, and five lines of 17 with their frame are about 90 tall.
        for (const [i, y] of ys.slice(1).entries()) expect((y - ys[i]!) / 2).toBeGreaterThanOrEqual(90)
      }
  })
  it('does not count an arrow to a note as a connection', () => {
    const nodes = [at('source', 'a', 0, 0), at('consumer', 'c', 0, 0), at('storage', 's', 0, 0), at('note', 'n', 0, 0)]
    const checks = reviewBoard(nodes, [link('a', 'c'), link('n', 's')], {})
    expect(checks.find((c) => c.id === 'loose')).toMatchObject({ ok: false, nodeIds: ['s'] })
  })
})

describe('layout with descriptions that are hidden', () => {
  it.each(['storage', 'transform', 'box'] as const)('leaves room for the one of a %s', (kind) => {
    // One under the other: the second one comes after everything the first one can show.
    const gap = (text: string) => {
      const [a, b] = [at(kind, 'a', 0, 0), at(kind, 'b', 0, 300)]
      a.data.text = text
      const [p, q] = arrange([a, b], [], 'compact', { columns: true, decisions: true, details: false }).map(rectOf)
      return Math.abs(q!.y - p!.y)
    }
    const lines = Array.from({ length: 10 }, (_, i) => `line ${i}`).join('\n')
    expect(gap(lines)).toBeGreaterThan(gap('') + 80)
    expect(gap('  \n ')).toBe(gap(''))
  })
})

describe('replacing a component', () => {
  const item = (label: string) => CATALOG.flatMap((g) => g.items).find((i) => i.label === label)!
  const made = (label: string, x = 300) => ({ ...createNode(item(label), { x, y: 0 }), id: 'a' })
  const node = () => s().nodes.find((n) => n.id === 'a')!
  const becomes = (label: string, patch: object, to: string) => {
    const { label: name, sub } = dataAs({ ...made(label).data, ...patch }, item(to))
    return [name, sub]
  }

  it('keeps the arrows, the place and what was written, in one undo step', () => {
    s().addNode(at('source', 'src', 0, 0))
    const aspects = { schedule: { picks: ['Daily'], note: '' } }
    const n = made('Batch ingest')
    Object.assign(n.data, { text: 'one\ntwo', columns: 'id bigint', colour: 'green', aspects })
    s().addNode(n, { from: 'src', as: 'source' })
    s().addNode(at('storage', 'out', 600, 0), { from: 'a', as: 'source' })
    const { edges } = s()
    const steps = s().past.length
    s().replace('a', item('Auto Loader'))
    expect(node()).toMatchObject({
      id: 'a', type: 'tile', position: { x: 300, y: 0 },
      data: { kind: 'transform', label: 'Auto Loader', icon: 'cloudUpload', text: 'one\ntwo', columns: 'id bigint', colour: 'green', aspects },
    })
    expect(s().edges).toEqual(edges)
    expect(s().past.length).toBe(steps + 1)
    s().replace('a', item('Auto Loader'))
    expect(s().past.length).toBe(steps + 1)
    s().undo()
    expect(node().data.label).toBe('Batch ingest')
  })

  it('keeps a name of its own, and says in the detail what it is now', () => {
    expect(becomes('Batch ingest', { label: 'Orders ingest' }, 'Auto Loader')).toEqual(['Orders ingest', 'Auto Loader'])
    expect(becomes('Batch ingest', { label: 'Orders ingest', sub: 'Auto Loader', icon: 'cloudUpload' }, 'Lakeflow Connect')).toEqual(['Orders ingest', 'Lakeflow Connect'])
    expect(becomes('Batch ingest', { label: 'Orders ingest', sub: 'every hour' }, 'Auto Loader')).toEqual(['Orders ingest', 'every hour'])
    expect(becomes('Auto Loader', { label: 'Orders ingest', sub: 'Auto Loader' }, 'Transform')).toEqual(['Orders ingest', ''])
    expect(becomes('App database', {}, 'REST API')).toEqual(['REST API', 'Third party'])
    expect(becomes('App database', { sub: 'Oracle' }, 'REST API')).toEqual(['REST API', 'Oracle'])
  })

  it('never loses a detail written by hand, even one the catalogue also has', () => {
    expect(becomes('Source', { label: 'Orders DB', sub: 'PostgreSQL' }, 'CDC connector')).toEqual(['Orders DB', 'PostgreSQL'])
    expect(becomes('Storage', { label: 'Sessions', sub: 'Redis' }, 'Cache')).toEqual(['Sessions', 'Redis'])
    expect(becomes('App database', { icon: 'chip' }, 'REST API')).toEqual(['REST API', 'Third party'])
  })

  it('does the same with the copy that is dropped as with the one of the catalogue', () => {
    const silver = made('Silver table').data
    for (const to of CATALOG.flatMap((g) => g.items)) expect(dataAs(silver, JSON.parse(JSON.stringify(to)))).toEqual(dataAs(silver, to))
    const delta = dataAs(silver, item('Delta table'))
    expect(differs(delta, JSON.parse(JSON.stringify(item('Delta table'))))).toBe(false)
  })

  it('keeps the layer beside a detail written by hand', () => {
    expect(becomes('Silver table', { sub: 'deduplicated' }, 'Delta table')).toEqual(['Delta table', 'Silver · deduplicated'])
    expect(becomes('Silver table', { sub: 'merged from bronze' }, 'Delta table')).toEqual(['Delta table', 'Silver · merged from bronze'])
    expect(becomes('Delta table', { sub: 'Silver · deduplicated' }, 'Iceberg table')).toEqual(['Iceberg table', 'Silver · deduplicated'])
    expect(becomes('Delta table', { sub: 'Silver · deduplicated' }, 'Gold table')).toEqual(['Gold table', 'deduplicated'])
    expect(becomes('Delta table', { label: 'orders', sub: 'Silver · deduplicated' }, 'Gold table')).toEqual(['orders', 'Gold · deduplicated'])
    expect(becomes('Delta table', { label: 'gold.orders', sub: 'Silver · copy' }, 'Iceberg table')).toEqual(['gold.orders', 'Silver · copy'])
    expect(becomes('Silver table', { sub: 'deduplicated' }, 'Cache')).toEqual(['Cache', 'deduplicated'])
  })

  it('knows what a renamed component already is', () => {
    const db = { ...made('App database').data, label: 'Orders DB' }
    expect(differs(db, item('App database'))).toBe(false)
    expect(differs(db, item('REST API'))).toBe(true)
    expect(becomes('Batch ingest', { label: 'Orders', sub: 'Auto Loader', icon: 'zap' }, 'Kafka topic')).toEqual(['Orders', 'Kafka topic'])
  })

  it('takes a layer for generated only in a table, and writes the one of the new table', () => {
    expect(becomes('Dashboard', { sub: 'Gold' }, 'BI tool')).toEqual(['BI tool', 'Gold'])
    expect(becomes('Silver table', { label: 'silver.orders', sub: 'deduplicated' }, 'Gold table')).toEqual(['silver.orders', 'Gold · deduplicated'])
  })

  it('keeps a table in its layer', () => {
    expect(becomes('Silver table', {}, 'Iceberg table')).toEqual(['Iceberg table', 'Silver · Apache Iceberg'])
    expect(becomes('Silver table', { label: 'orders' }, 'Iceberg table')).toEqual(['orders', 'Silver · Iceberg table'])
    expect(becomes('Silver table', { label: 'orders', sub: 'Silver · Iceberg table', icon: 'iceberg' }, 'Delta table')).toEqual(['orders', 'Silver · Delta table'])
    expect(becomes('Silver table', { label: 'silver.orders' }, 'Iceberg table')).toEqual(['silver.orders', 'Iceberg table'])
    expect(becomes('Silver table', {}, 'Gold table')).toEqual(['Gold table', 'Gold · business'])
    expect(becomes('Silver table', {}, 'Cache')).toEqual(['Cache', 'Redis'])
  })

  it('takes the shape of the new one, unless another had been picked', () => {
    s().addNode(made('Queue'))
    s().replace('a', item('Bronze table'))
    expect(node().type).toBe('wide')
    s().setShape(['a'], 'box')
    s().replace('a', item('Auto Loader'))
    expect(node()).toMatchObject({ type: 'box', width: 160 })
  })

  it('goes to and from a box with its colour', () => {
    s().addNode(made('Box'))
    s().replace('a', item('Auto Loader'))
    expect(node()).toMatchObject({ type: 'tile', data: { colour: '' } })
    expect(node().width).toBeUndefined()
    s().setColour(['a'], 'pink')
    s().replace('a', item('Box'))
    expect(node()).toMatchObject({ type: 'box', width: 160, data: { tint: 'pink', colour: '' } })
  })

  it('leaves notes and zones alone', () => {
    expect(differs(at('note', 'n', 0, 0).data, item('Auto Loader'))).toBe(false)
    expect(differs(made('Auto Loader').data, item('Zone'))).toBe(false)
  })

  it('offers first what does the same job, never itself', () => {
    const [first, rest] = alternatives(made('Batch ingest'))
    expect(first!.title).toBe('Ingest')
    const names = first!.items.map((i) => i.label)
    expect(names).toContain('Auto Loader')
    expect(names).not.toContain('Batch ingest')
    expect(rest!.items.some((i) => i.kind === 'zone' || i.kind === 'note')).toBe(false)
    const own = made('Auto Loader')
    Object.assign(own.data, { label: 'Orders ingest' })
    expect(alternatives(own)[0]!.title).toBe('Ingest')
  })
})

describe('several arrows at once', () => {
  it('changes only the ones given, in one undo step, and keeps the rest of each', () => {
    for (const [i, id] of ['a', 'b', 'c', 'd'].entries()) s().addNode(at('storage', id, i * 300, 0))
    for (const [a, b] of [['a', 'b'], ['b', 'c'], ['c', 'd']]) s().connect({ source: a!, target: b!, sourceHandle: 'right', targetHandle: 'left' })
    const [one, two, three] = s().edges.map((e) => e.id) as [string, string, string]
    s().patchEdge(one, { label: '80k/s' })
    const steps = s().past.length
    const modes = () => s().edges.map((e) => e.data!.mode)
    s().patchEdges([one, two], { mode: 'stream' })
    expect(modes()).toEqual(['stream', 'stream', 'batch'])
    expect(s().edges[0]!.data!.label).toBe('80k/s')
    expect(s().past.length).toBe(steps + 1)
    s().patchEdges([one, two], { mode: 'stream' })
    expect(s().past.length).toBe(steps + 1)
    s().patchEdges([one, two, three], { line: 'curved' })
    expect(s().edges.map((e) => e.data!.line)).toEqual(['curved', 'curved', 'curved'])
    s().undo()
    s().undo()
    expect(modes()).toEqual(['batch', 'batch', 'batch'])
  })
})

describe('selecting everything', () => {
  it('takes the arrows too, and a copy leaves only the new ones selected', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('storage', 'b', 300, 0), { from: 'a', as: 'source' })
    s().selectAll()
    expect([...s().nodes, ...s().edges].every((x) => x.selected)).toBe(true)
    s().duplicate()
    expect(s().edges).toHaveLength(2)
    expect(s().edges[0]!.selected).toBeFalsy()
    expect(s().nodes.filter((n) => n.selected)).toHaveLength(2)
  })
})

describe('the clipboard', () => {
  const two = () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('storage', 'b', 300, 0), { from: 'a', as: 'source' })
    s().patchNode('a', { text: 'kept' })
    s().select(['a', 'b'])
  }

  it('copies what is selected as text, with its inner arrows and nothing of how it is shown', () => {
    expect(s().copy()).toBeNull()
    two()
    const text = s().copy()!
    const clip = JSON.parse(text)
    expect(clip.nodes.map((n: BoardNode) => n.id)).toEqual(['a', 'b'])
    expect(clip.edges).toHaveLength(1)
    expect(text).not.toContain('selected')
  })

  it('pastes in another board what the system clipboard brings, each time a step further', () => {
    two()
    const text = s().copy()!
    // As another tab would: it only has the text.
    s().newBoard()
    expect(s().paste(text)).toBe(true)
    expect(s().nodes.map((n) => n.data.text)).toEqual(['kept', ''])
    expect(s().edges).toHaveLength(1)
    expect(s().nodes.some((n) => n.id === 'a')).toBe(false)
    const first = s().nodes[0]!.position
    expect(s().paste(text)).toBe(true)
    expect(s().nodes).toHaveLength(4)
    expect(s().nodes[2]!.position).toEqual({ x: first.x + 32, y: first.y + 32 })
    s().undo()
    expect(s().nodes).toHaveLength(2)
  })

  it('leaves alone a clipboard with something else in it', () => {
    two()
    s().copy()
    for (const other of ['hello', '{"nodes":[]}', '{"pizarra":"clip","nodes":[7]}', '{"pizarra":"clip"']) expect(s().paste(other)).toBe(false)
    expect(s().nodes).toHaveLength(2)
    // A browser that says nothing about the clipboard still gets what was copied here.
    expect(s().paste()).toBe(true)
    expect(s().nodes).toHaveLength(4)
  })
})

describe('the shape of a component', () => {
  const full = () => {
    const n = at('storage', 'a', 100, 100)
    Object.assign(n.data, { sub: 'Delta', text: 'one\ntwo', columns: 'id bigint pk', icon: 'table', colour: 'green', aspects: { load: { picks: ['Append'], note: '' } } })
    return n
  }
  const node = (id = 'a') => s().nodes.find((n) => n.id === id)!

  it('changes without losing anything written in it, nor its arrows', () => {
    s().addNode(full())
    s().addNode(at('consumer', 'b', 500, 100))
    s().connect({ source: 'a', target: 'b', sourceHandle: 'right', targetHandle: 'left' })
    const { data } = node()
    for (const shape of ['tile', 'box', 'wide'] as const) {
      s().setShape(['a'], shape)
      expect(node().type).toBe(shape)
      expect(node().data).toEqual(data)
      expect(node().width !== undefined).toBe(shape === 'box')
    }
    expect(s().edges).toHaveLength(1)
    s().undo()
    expect(node().type).toBe('box')
  })

  it('is saved even when nothing else changes', () => {
    s().addNode({ ...full(), measured: { width: 170, height: 200 } })
    vi.runAllTimers()
    const { x, y } = node().position
    s().setShape(['a'], 'tile')
    expect(node().position).toEqual({ x, y })
    vi.runAllTimers()
    expect(JSON.parse(localStorage.getItem(`pizarra:board:${s().boardId}`)!).nodes[0].type).toBe('tile')
  })

  it('does not climb over what is above when it is tall', () => {
    const tall = full()
    tall.data.columns = Array.from({ length: 10 }, (_, i) => `c${i} int`).join('\n')
    s().addNode(tall)
    s().setShape(['a'], 'box')
    expect(node().position.y).toBe(100)
    s().setShape(['a'], 'wide')
    expect(node().position.y).toBe(100)
  })

  it('keeps the ports level, so a straight arrow stays straight', () => {
    const small = full()
    Object.assign(small.data, { text: '', columns: '' })
    s().addNode(small)
    const port = () => node().position.y + (node().type === 'box' ? node().height! / 2 : 28)
    const before = port()
    for (const shape of ['box', 'tile', 'wide'] as const) {
      s().setShape(['a'], shape)
      expect(port()).toBe(before)
    }
  })

  it('leaves notes and zones alone, and adds no step when nothing changes', () => {
    s().addNode(at('note', 'n', 0, 0))
    s().addNode(at('zone', 'z', 0, 0))
    s().addNode(full())
    const steps = s().past.length
    s().setShape(['n', 'z', 'a'], 'wide')
    expect(s().past.length).toBe(steps)
    expect([node('n').type, node('z').type]).toEqual(['note', 'zone'])
  })

  it('is saved with the board, and a wrong one is the usual for its kind', () => {
    const read = (kind: 'storage' | 'note' | 'box', type: string) =>
      parseBoard(JSON.parse(JSON.stringify({ ...emptyBoard('A'), nodes: [{ ...at(kind, 'a', 0, 0), type }] }))).nodes[0]!
    expect(read('storage', 'box')).toMatchObject({ type: 'box', width: 160, height: 72 })
    expect(read('box', 'tile').type).toBe('tile')
    expect(read('box', 'tile').width).toBeUndefined()
    expect(read('storage', 'zone').type).toBe('wide')
    expect(read('note', 'wide').type).toBe('note')
  })
})

describe('text that is kept by taking hold of a corner', () => {
  it('is a step of its own, before the resize', () => {
    s().addNode(at('zone', 'z', 0, 0, { width: 380, height: 260 }))
    s().beginGesture('resize', ['z'])
    s().patchNode('z', { text: 'long\ntext' })
    s().onNodesChange(new NodeChangeset([{ id: 'z', type: 'dimensions', dimensions: { width: 500, height: 400 }, resizing: true, setAttributes: true }]))
    s().endGesture()
    const z = () => s().nodes.find((n) => n.id === 'z')!
    expect([z().width, z().data.text]).toEqual([500, 'long\ntext'])
    s().undo()
    expect([z().width, z().data.text]).toEqual([380, 'long\ntext'])
    s().undo()
    expect([z().width, z().data.text]).toEqual([380, ''])
  })

  it('corrects a height that was written down wrong', () => {
    s().addNode({ ...at('box', 'b', 0, 0, { width: 100, height: 158 }), measured: { width: 100, height: 62 } })
    s().growTo('b', 158)
    expect(rectOf(s().nodes.find((n) => n.id === 'b')!).height).toBe(158)
    expect(s().nodes.find((n) => n.id === 'b')!.measured!.height).toBe(158)
  })
})

describe('arrows around what is in their way', () => {
  const card = (x: number, y: number, width = 120, height = 60): Rect => ({ x, y, width, height })
  const port = (r: Rect, side: string) => ({
    x: side === 'left' ? r.x : side === 'right' ? r.x + r.width : r.x + r.width / 2,
    y: side === 'top' ? r.y : side === 'bottom' ? r.y + r.height : r.y + r.height / 2,
    side: side as Position,
    card: r,
  })
  const behind = (points: { x: number; y: number }[], r: Rect) =>
    points.some((p, i) => {
      const q = points[i - 1]
      return q && Math.min(p.x, q.x) < r.x + r.width && Math.max(p.x, q.x) > r.x && Math.min(p.y, q.y) < r.y + r.height && Math.max(p.y, q.y) > r.y
    })
  const clear = (from: Rect, to: Rect, others: Rect[], sides = ['right', 'left']) => {
    const { points } = elbowAround(port(from, sides[0]!), port(to, sides[1]!), others)
    for (const r of [...others, from, to]) expect(behind(points, r), JSON.stringify([points, r])).toBe(false)
    points.slice(1).forEach((p, i) => expect(p.x === points[i]!.x || p.y === points[i]!.y).toBe(true))
    return points
  }
  const [a, b] = [card(0, 0), card(600, 0)]

  it('leaves alone an arrow with nothing in its way', () => {
    const { points, around } = elbowAround(port(a, 'right'), port(b, 'left'), [card(300, 200)])
    expect(points).toEqual(elbowPoints(port(a, 'right'), port(b, 'left')))
    expect(around).toEqual([])
  })
  it('goes around one, several, a wall with a gap, and one right in front of the port', () => {
    clear(a, b, [card(300, 0)])
    clear(a, b, [card(200, 0), card(400, -20)])
    const through = clear(a, b, [card(300, -200, 120, 190), card(300, 14, 120, 300)])
    expect(Math.min(...through.map((p) => p.y))).toBeGreaterThan(-200)
    clear(a, b, [card(130, 0)])
    clear(a, card(300, 0), [card(140, -30, 140, 120)])
    clear(a, card(0, 400), [card(-20, 180, 200, 60)], ['bottom', 'top'])
    clear(a, card(0, 400), [card(-20, 180, 200, 60)], ['right', 'right'])
  })
  it('takes the same way in both directions', () => {
    const wall = [card(300, -30, 120, 120)]
    expect(elbowAround(port(a, 'right'), port(b, 'left'), wall).points).toHaveLength(elbowAround(port(b, 'left'), port(a, 'right'), wall).points.length)
  })
  it('still draws an arrow that has no way around', () => {
    const { points } = elbowAround(port(a, 'right'), port(b, 'left'), [card(-50, -50, 800, 200)])
    expect(points[0]).toMatchObject({ x: 120, y: 30 })
    expect(points.at(-1)).toMatchObject({ x: 600, y: 30 })
  })
  it('is never hidden on a crowded board', () => {
    // A fixed scatter of cards with room between them.
    const cards = Array.from({ length: 30 }, (_, i) => card((i % 6) * 190 + ((i * 37) % 40), Math.floor(i / 6) * 120 + ((i * 53) % 40)))
    for (const from of cards) for (const to of cards) if (from !== to) clear(from, to, cards.filter((r) => r !== from && r !== to))
  })
  it('gives each arrow that goes around its own lane, with its label apart from the others', () => {
    const cards = new Map([['a', a], ['wall', card(300, 0)], ['b', b], ['c', card(0, 100)], ['d', card(600, 100)]])
    const arrow = (source: string, target: string): Arrow => {
      const [from, to] = [port(cards.get(source)!, 'right'), port(cards.get(target)!, 'left')]
      return {
        id: source + target, source, target, line: 'elbow', label: { width: 80, height: 18 },
        ends: { sourceX: from.x, sourceY: from.y, sourcePosition: from.side, targetX: to.x, targetY: to.y, targetPosition: to.side },
      }
    }
    const arrows = [arrow('a', 'b'), arrow('b', 'a'), arrow('c', 'd')]
    const ways = routeAll(arrows, cards)
    // The one with a clear way is drawn as if the others were not there.
    expect(ways.get('cd')![0]).toBe(route(arrows[2]!.ends, 'elbow', { source: cards.get('c')!, target: cards.get('d')! })[0])
    const level = (id: string) => ways.get(id)![3]!.filter(([p, q]) => p.y === q.y && Math.abs(p.x - q.x) > 200)
    for (const [p] of level('ab')) for (const [q] of level('ba')) expect(Math.abs(p.y - q.y)).toBeGreaterThanOrEqual(6)
    const spots = [...ways.values()].map(([, x, y]) => ({ x, y }))
    spots.forEach((p, i) => spots.slice(i + 1).forEach((q) => expect(Math.abs(p.x - q.x) >= 80 || Math.abs(p.y - q.y) >= 18, JSON.stringify(spots)).toBe(true)))
  })
  it('does not put its label over a component beside the line', () => {
    const cards = new Map([['n1', card(286, 8, 208, 101)], ['n2', card(572, 8, 120, 156)], ['n5', card(286, 236, 120, 113)], ['n6', card(572, 252, 120, 81)]])
    const arrow: Arrow = {
      id: 'e', source: 'n2', target: 'n5', line: 'elbow', label: { width: 152, height: 20 },
      ends: { sourceX: 632, sourceY: 4.5, sourcePosition: 'top' as Position, targetX: 346, targetY: 352.5, targetPosition: 'bottom' as Position },
    }
    const [, x, y] = routeAll([arrow], cards).get('e')!
    for (const r of cards.values()) expect(x + 76 <= r.x || x - 76 >= r.x + r.width || y + 10 <= r.y || y - 10 >= r.y + r.height, JSON.stringify([x, y, r])).toBe(true)
  })
  it('bends a curve only when it would go behind something', () => {
    const ends = { sourceX: 120, sourceY: 30, targetX: 600, targetY: 30, sourcePosition: 'right' as Position, targetPosition: 'left' as Position }
    const cards = { source: a, target: b }
    const usual = route(ends, 'curved', cards)
    expect(route(ends, 'curved', cards, { cards: [card(300, 200)] })).toEqual(usual)
    expect(route(ends, 'curved', cards, { cards: [card(300, 0)] })[0]).not.toBe(usual[0])
  })
})

describe('small parts', () => {
  it('colours a table by the layer in its name', () => {
    const layer = (label: string, sub = '') => layerOf({ kind: 'storage', label, sub })
    expect(layer('bronze.orders')).toBe('bronze')
    expect(layer('main.gold_revenue')).toBe('gold')
    expect(layer('orders', 'Silver · cleaned')).toBe('silver')
    expect(layer('gold.orders', 'from silver')).toBe('gold')
    expect(layer('golden_records')).toBeNull()
    expect(layer('marigold')).toBeNull()
    expect(layerOf({ kind: 'transform', label: 'bronze to silver' })).toBeNull()
  })
  it('has a drawing for every icon of the catalogue', () => {
    const missing = CATALOG.flatMap((g) => g.items).filter((i) => i.icon && !Object.hasOwn(NAMED, i.icon))
    expect(missing).toEqual([])
  })
  it('opens every template without losing anything', () => {
    for (const { name, json } of EXAMPLES) {
      const raw = JSON.parse(json)
      const board = parseBoard(raw)
      expect(board.nodes.length, name).toBe(raw.nodes.length)
      expect(board.edges.length, name).toBe(raw.edges.length)
      expect(board.nodes.filter((n) => n.data.icon && !Object.hasOwn(NAMED, n.data.icon)), name).toEqual([])
    }
  })
  it('offers each icon once, and every one has a drawing', () => {
    const names = ICON_CHOICES.map(([name]) => name)
    expect(names.filter((n) => !Object.hasOwn(NAMED, n))).toEqual([])
    expect(new Set(names.map((n) => NAMED[n])).size).toBe(names.length)
    expect(Object.keys(NAMED).filter((n) => !names.includes(n))).toEqual([])
  })
  it('brings a selected zone to the front without covering the zones inside it', () => {
    const zones = [
      at('zone', 'nested', 20, 20, { width: 100, height: 100 }),
      at('zone', 'big', 0, 0, { width: 500, height: 400 }),
      at('zone', 'overlapping', 400, 300, { width: 300, height: 200 }),
    ]
    const order = (nodes: BoardNode[]) => stackZones(nodes).sort((a, b) => a.zIndex! - b.zIndex!).map((n) => n.id)
    expect(order(zones)).toEqual(['big', 'overlapping', 'nested'])
    expect(order(zones.map((z) => ({ ...z, selected: z.id === 'big' })))).toEqual(['overlapping', 'big', 'nested'])
  })
  it('reads columns', () => {
    expect(parseColumns('id bigint pk\n\namount decimal(10, 2),\nname')).toEqual([
      { name: 'id', type: 'bigint', key: 'PK' },
      { name: 'amount', type: 'decimal(10, 2)', key: '' },
      { name: 'name', type: '', key: '' },
    ])
  })
  it('finds components by keyword', () => {
    expect(searchCatalog('kafka')[0]!.label).toBe('Kafka topic')
    expect(searchCatalog('dlt')[0]!.label).toBe('Declarative Pipeline')
    expect(searchCatalog('delta')[0]!.label).toBe('Delta table')
    expect(searchCatalog('iceberg')[0]!.label).toBe('Iceberg table')
    expect(searchCatalog('open table format').map((i) => i.label)).toEqual(['Open table format', 'Delta table', 'Iceberg table', 'Hudi table'])
    expect(searchCatalog('delta live tables')[0]!.label).toBe('Declarative Pipeline')
    // With no match, Enter adds a box with the typed name.
    expect(searchCatalog('crm')).toEqual([])
    expect(searchCatalog('zzz')).toEqual([])
  })
  it('starts every group with generic components, then those of Databricks', () => {
    for (const { title, items } of CATALOG) {
      const first = items.findIndex((i) => i.databricks)
      if (first < 0) continue
      expect(first, title).toBeGreaterThanOrEqual(4)
      const last = items.findLastIndex((i) => i.databricks)
      expect(items.slice(first, last + 1).every((i) => i.databricks), title).toBe(true)
    }
    expect(searchCatalog('databricks').every((i) => i.databricks)).toBe(true)
  })
  it('lets what looks after the whole design stand beside the flow', () => {
    const flow = [at('source', 'a', 0, 0), at('storage', 'b', 0, 0), at('consumer', 'c', 0, 0)]
    const add = (label: string) => createNode(CATALOG.flatMap((g) => g.items).find((i) => i.label === label)!, { x: 0, y: 0 })
    const loose = (...labels: string[]) =>
      reviewBoard([...flow, ...labels.map(add)], [link('a', 'b'), link('b', 'c')], {}).find((c) => c.id === 'loose')!
    expect(loose('Monitoring', 'Access control', 'Data catalog', 'Orchestrator', 'Unity Catalog', 'Lakeflow Job').ok).toBe(true)
    expect(loose('Quality', 'Join').nodeIds).toHaveLength(2)
  })
  it('has no repeated names in the catalogue', () => {
    const names = CATALOG.flatMap((g) => g.items.map((i) => i.label))
    expect(new Set(names).size).toBe(names.length)
  })
  it('checks the shape of a design, loops included', () => {
    const nodes = [at('source', 'a', 0, 0), at('storage', 'b', 0, 0), at('consumer', 'c', 0, 0), at('source', 'x', 0, 0)]
    const checks = reviewBoard(nodes, [link('a', 'b'), link('b', 'a'), link('b', 'c')], { schedule: { picks: ['Daily'], note: '' } })
    const get = (id: string) => checks.find((c) => c.id === id)!
    expect(get('paths')).toMatchObject({ ok: false, nodeIds: ['x'] })
    expect(get('loose').nodeIds).toEqual(['x'])
    expect(get('schedule').ok).toBe(true)
  })
  describe('decisions in the checklist', () => {
    const say = (n: BoardNode, ...ids: AspectId[]) => ({
      ...n,
      data: { ...n.data, aspects: Object.fromEntries(ids.map((id) => [id, { picks: ['x'], note: '' }])) },
    })
    const stream = (e: BoardEdge): BoardEdge => ({ ...e, data: { ...e.data!, mode: 'stream' } })
    const check = (nodes: BoardNode[], edges: BoardEdge[], id: string) => reviewBoard(nodes, edges, {}).find((c) => c.id === id)

    it('asks only what applies, and describes everything it asks', () => {
      const ids = (nodes: BoardNode[], edges: BoardEdge[]) => reviewBoard(nodes, edges, {}).filter((c) => c.aspect).map((c) => c.id)
      const always = ['quality', 'access', 'alerting', 'parallelism', 'history', 'retention', 'audit']
      expect(ids([], [])).toEqual(always)
      const nodes = [at('source', 'a', 0, 0), at('transform', 't', 300, 0), at('storage', 'b', 600, 0), at('consumer', 'c', 900, 0)]
      const edges = [link('a', 't'), link('t', 'b'), link('b', 'c')]
      expect(ids(nodes, edges)).toEqual(['schedule', 'errors', 'load', 'freshness', ...always])
      expect(ids(nodes, edges.map(stream))).toEqual(['schedule', 'errors', 'load', 'freshness', 'delivery', 'late', ...always])
      expect(ids(nodes, edges.map(stream)).sort()).toEqual(ASPECTS.map((a) => a.id).sort())
      expect(reviewBoard(nodes, edges.map(stream), {}).every((c) => c.about)).toBe(true)
    })
    it('says how many are missing, and leads to them', () => {
      const nodes = [at('transform', 't', 0, 0), at('storage', 'b', 0, 0), say(at('storage', 'c', 0, 0), 'load'), at('storage', 'given', 0, 0)]
      const edges = [link('t', 'b'), link('t', 'c'), link('given', 't')]
      // Nothing on the board writes into `given`.
      expect(check(nodes, edges, 'load')).toMatchObject({ ok: false, count: '1 of 2 stores', nodeIds: ['b'], edgeIds: [] })
      const done = [nodes[0]!, say(nodes[1]!, 'load'), ...nodes.slice(2)]
      expect(check(done, edges, 'load')).toMatchObject({ ok: true, count: '2 of 2 stores', nodeIds: ['b', 'c'] })
      expect(check(nodes, edges.map(stream), 'delivery')).toMatchObject({ count: '0 of 3 streams', nodeIds: [], edgeIds: edges.map((e) => e.id) })
    })
    it('takes a decision from the piece, from what is next to it, or from a zone around it', () => {
      const a = at('source', 'a', 20, 20)
      const t = at('transform', 't', 520, 20)
      const flow = [link('a', 't')]
      expect(check([a, t], flow, 'schedule')!.ok).toBe(false)
      expect(check([a, say(t, 'schedule')], flow, 'schedule')!.ok).toBe(true)
      // A stream brings its own schedule.
      expect(check([a, t], flow.map(stream), 'schedule')).toMatchObject({ ok: true, nodeIds: ['a'] })
      const inner = at('zone', 'in', 500, 0, { width: 300, height: 200 })
      const outer = at('zone', 'out', 480, -60, { width: 400, height: 400 })
      expect(check([say(outer, 'errors'), inner, a, t], flow, 'errors')!.ok).toBe(true)
      expect(check([say(outer, 'errors'), inner, a, { ...t, position: { x: 1500, y: 20 } }], flow, 'errors')!.ok).toBe(false)
      // A dashboard behind a warehouse is as fresh as the table, but the table before that one says nothing.
      const read = [at('storage', 's', 0, 0), at('storage', 'g', 0, 0), at('consumer', 'w', 0, 0), at('consumer', 'd', 0, 0)]
      const chain = [link('s', 'g'), link('g', 'w'), link('w', 'd'), link('d', 'w')]
      expect(check([read[0]!, say(read[1]!, 'freshness'), ...read.slice(2)], chain, 'freshness')).toMatchObject({ ok: true, count: '2 of 2 consumers' })
      expect(check([say(read[0]!, 'freshness'), ...read.slice(1)], chain, 'freshness')).toMatchObject({ ok: false, count: '0 of 2 consumers' })
    })
    it('listens to what runs the steps, and to zones that overlap', () => {
      const nodes = [at('source', 'a', 20, 20), at('transform', 't', 520, 20), at('storage', 'b', 900, 20)]
      const flow = [link('a', 't'), link('t', 'b')]
      const dag = say({ ...createNode(CATALOG.flatMap((g) => g.items).find((i) => i.label === 'Airflow DAG')!, { x: 520, y: 400 }), id: 'dag' }, 'schedule', 'errors')
      const control = { ...link('dag', 't'), data: { ...link('dag', 't').data!, mode: 'control' as const } }
      for (const edges of [flow, [...flow, control]]) {
        expect(check([...nodes, dag], edges, 'schedule')).toMatchObject({ ok: true, count: '1 of 1 source' })
        expect(check([...nodes, dag], edges, 'errors')).toMatchObject({ ok: true, count: '1 of 1 step' })
      }
      const big = say(at('zone', 'big', 480, -60, { width: 700, height: 300 }), 'errors')
      const sticksOut = at('zone', 'small', 500, 0, { width: 300, height: 260 })
      expect(check([big, sticksOut, ...nodes], flow, 'errors')!.ok).toBe(true)
      // A catalogue that looks after a table does not write into it.
      const governed = { ...link('t', 'b'), data: { ...link('t', 'b').data!, mode: 'control' as const } }
      expect(check(nodes, [governed], 'load')).toBeUndefined()
    })
    it('asks how fresh the data is where it is read, not of the warehouse in front', () => {
      const nodes = [at('storage', 'g', 0, 0), at('consumer', 'w', 0, 0), at('consumer', 'd', 0, 0)]
      const edges = [link('g', 'w'), link('w', 'd')]
      expect(check(nodes, edges, 'freshness')).toMatchObject({ count: '0 of 1 consumer', nodeIds: ['d'] })
      for (const i of [0, 1, 2]) expect(check(nodes.map((n, j) => (i === j ? say(n, 'freshness') : n)), edges, 'freshness')!.ok).toBe(true)
    })
    it('still counts what older boards decided for the whole design', () => {
      const nodes = [at('source', 'a', 0, 0), at('transform', 't', 0, 0)]
      const checks = reviewBoard(nodes, [link('a', 't')], { errors: { picks: [], note: 'Retry twice' }, alerting: { picks: ['Job failure'], note: '' } })
      expect(checks.filter((c) => c.aspect && c.ok).map((c) => c.id)).toEqual(['errors', 'alerting'])
      // They lead to the whole design, not to a piece where nothing is written.
      for (const c of checks.filter((o) => o.aspect && o.ok)) expect([c.onBoard, c.nodeIds ?? [], c.edgeIds ?? []]).toEqual([true, [], []])
    })
  })
})

describe('how the board looks', () => {
  it('is kept with the board, can be undone and starts as usual in older files', () => {
    expect(s().look).toMatchObject({ decisions: true, colours: 'kind', legend: false, snap: true })
    s().setLook({ colours: 'grey', legend: true })
    s().setLook({ colours: 'grey' })
    expect(s().past).toHaveLength(1)
    expect(parseBoard(JSON.parse(JSON.stringify(toBoard(s())))).look).toMatchObject({ colours: 'grey', legend: true, dots: true })
    vi.advanceTimersByTime(500)
    const id = s().boardId
    s().newBoard()
    expect(s().look.colours).toBe('kind')
    s().openBoard(id)
    expect(s().look.colours).toBe('grey')
    s().setLook({ snap: false })
    s().undo()
    expect(s().look.snap).toBe(true)
    const { look: _look, ...old } = toBoard(s())
    expect(parseBoard(old).look.colours).toBe('kind')
    expect(parseBoard({ ...old, look: { colours: 'neon', dots: 'no', columns: false } }).look).toMatchObject({ colours: 'kind', dots: true, columns: false })
  })
  it('tones the colours down without losing the picked ones', () => {
    const table = at('storage', 'bronze.orders', 0, 0).data
    const step = { ...at('transform', 'clean', 0, 0).data, colour: 'pink' as const }
    const zone = { ...at('zone', 'z', 0, 0).data, tint: 'silver' as const }
    expect([table, step, zone].map((d) => drawnColour(d, 'kind'))).toEqual(['kind-storage layer-bronze', 'kind-transform tint-pink', 'tint-silver'])
    expect([table, step, zone].map((d) => drawnColour(d, 'layers'))).toEqual(['kind-plain layer-bronze', 'kind-plain', 'tint-silver'])
    expect([table, step, zone].map((d) => drawnColour(d, 'grey'))).toEqual(['kind-plain', 'kind-plain', 'tint-grey'])
    expect(step.colour).toBe('pink')
  })
  it('tidies with room for what is hidden, so a table stays in its zone when it is shown again', () => {
    const table = { ...at('storage', 't', 40, 80), measured: { width: 170, height: 56 } }
    table.data = { ...table.data, columns: Array.from({ length: 9 }, (_, i) => `column_${i} string`).join('\n') }
    const zone = at('zone', 'z', 0, 0, { width: 260, height: 260 })
    const done = arrange([zone, table], [], 'compact', { columns: false, decisions: true, details: true })
    const shown = done.map((n) => (n.id === 't' ? { ...n, measured: { width: 170, height: 56 + 9 * 21 } } : n))
    expect(parentZones(shown).get('t')).toBe('z')
    const [z, t] = shown.map(rectOf)
    expect(t!.y + t!.height).toBeLessThanOrEqual(z!.y + z!.height)
  })
  it('explains in the legend only what is on the board', () => {
    const nodes = [at('source', 'a', 0, 0), at('storage', 'gold.b', 0, 0), at('note', 'n', 0, 0)]
    const edges = [link('a', 'gold.b')]
    const labels = (colours: 'kind' | 'layers' | 'grey') => legendOf(nodes, edges, colours).colours.map((c) => c.label)
    expect(legendOf(nodes, edges, 'kind').flows).toEqual(['batch'])
    expect(labels('kind')).toEqual(['Source', 'Gold'])
    expect(labels('layers')).toEqual(['Gold'])
    expect(labels('grey')).toEqual([])
  })
})

describe('lining up while dragging', () => {
  const box = (x: number, y: number, height = 56) => ({ x, y, width: 190, height, port: 28 })
  it('stops in line with the ports of what is around, whatever its height', () => {
    const { dy, guides } = lineUp(box(400, 103, 120), [box(0, 100)], 5)
    expect(dy).toBe(-3)
    expect(guides).toEqual([{ axis: 'y', at: 128, from: 0, to: 590 }])
  })
  it('leaves alone what is too far', () => {
    expect(lineUp(box(400, 110), [box(0, 100)], 5)).toEqual({ dx: 0, dy: 0, guides: [] })
    expect(lineUp(box(0, 2003), [box(0, 100)], 5).guides).toEqual([])
  })
  const drag = (x: number, y: number, dragging = true) =>
    s().onNodesChange(new NodeChangeset<BoardNode>([{ type: 'position', id: 'b', position: { x, y }, dragging }]))
  it('does it on the board, and lets go of the line at the end', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('source', 'b', 400, 80))
    s().beginGesture('move', ['b'], 5)
    drag(400, 40)
    expect(s().guides).toEqual([])
    drag(400, 4)
    expect(s().nodes[1]!.position).toEqual({ x: 400, y: 0 })
    expect(s().guides).toHaveLength(1)
    drag(400, 4, false)
    s().endGesture()
    vi.runAllTimers()
    expect(s().nodes[1]!.position).toEqual({ x: 400, y: 0 })
    expect(s().guides).toEqual([])
    s().undo()
    expect(s().nodes[1]!.position).toEqual({ x: 400, y: 80 })
  })
  it('can be turned off', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('source', 'b', 400, 80))
    s().setLook({ guides: false })
    s().beginGesture('move', ['b'], 5)
    drag(400, 4)
    expect(s().nodes[1]!.position.y).toBe(4)
  })
})

describe('stages', () => {
  const names = () => s().stages.map((x) => (x.content ? x.name : `[${x.name}]`))
  const labels = () => s().nodes.map((n) => n.data.label)
  beforeEach(() => {
    s().addNode(at('source', 'a', 0, 0))
    s().addStage()
    s().addNode(at('storage', 'b', 300, 0))
  })
  it('goes on with a copy and keeps the first as it was', () => {
    expect(names()).toEqual(['Stage 1', '[Stage 2]'])
    s().openStage(s().stages[0]!.id)
    expect(labels()).toEqual(['a'])
    s().openStage(s().stages[1]!.id)
    expect(labels()).toEqual(['a', 'b'])
  })
  it('undoes where the change was made, and brings a deleted stage back', () => {
    s().openStage(s().stages[0]!.id)
    s().undo()
    expect([names(), labels()]).toEqual([['Stage 1', '[Stage 2]'], ['a']])
    s().redo()
    expect([names(), labels()]).toEqual([['[Stage 1]', 'Stage 2'], ['a']])
    s().removeStage(s().stages[0]!.id)
    expect([names(), labels()]).toEqual([[], ['a', 'b']])
    s().undo()
    expect([names(), labels()]).toEqual([['[Stage 1]', 'Stage 2'], ['a']])
  })
  it('deletes one that is not open without moving from the open one', () => {
    s().addStage()
    s().removeStage(s().stages[0]!.id)
    expect(names()).toEqual(['Stage 2', '[Stage 3]'])
  })
  it('is kept in the file and in the browser', () => {
    const file = JSON.parse(JSON.stringify(toBoard(s())))
    expect(file.stages.map((x: { content: { nodes: unknown[] } | null }) => x.content?.nodes.length ?? null)).toEqual([1, null])
    s().openStage(s().stages[0]!.id)
    vi.runAllTimers()
    expect(JSON.parse(localStorage.getItem(`pizarra:board:${s().boardId}`)!).stages[1].content.nodes).toHaveLength(2)
    s().importBoard(JSON.stringify(file))
    expect([names(), labels()]).toEqual([['Stage 1', '[Stage 2]'], ['a', 'b']])
  })
  it('puts up with files that say it wrong', () => {
    const base = toBoard(s())
    const read = (stages: unknown) => parseBoard({ ...base, stages }).stages.map((x) => !!x.content)
    const content = { nodes: [], edges: [] }
    expect(read('no')).toEqual([])
    expect(read([{ id: 'x', name: 'x', content: null }])).toEqual([])
    expect(read([{ id: 'x', content }, { id: 'x', content }])).toEqual([false, true, true])
    expect(read([{ id: 'x' }, { id: 'y' }, { id: 'z', content }])).toEqual([false, true])
    // A damaged stage is not taken for the open one, which would lose both.
    expect(() => read([{ id: 'x', content: { nodes: [] } }, { id: 'y' }, { id: 'z', content }])).toThrow()
  })
  it('does not go on with a drag in the stage that is opened meanwhile', () => {
    const drag = (x: number, dragging = true) => s().onNodesChange(new NodeChangeset<BoardNode>([{ type: 'position', id: 'a', position: { x, y: 0 }, dragging }]))
    s().beginGesture('move', ['a'])
    drag(200)
    s().openStage(s().stages[0]!.id)
    drag(208)
    drag(208, false)
    s().endGesture()
    vi.runAllTimers()
    expect(s().nodes[0]!.position.x).toBe(0)
    // And the next thing that moves does move.
    drag(16, false)
    expect(s().nodes[0]!.position.x).toBe(16)
  })
  it('stays on its stage, with its undo steps, when another tab only looks at another one', () => {
    vi.runAllTimers()
    const key = `pizarra:board:${s().boardId}`
    const tell = (board: unknown) => {
      localStorage.setItem(key, JSON.stringify(board))
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'x' }))
    }
    const { nodes, edges, stages } = toBoard(s())
    const [one, two] = stages
    const there = { ...toBoard(s()), ...one!.content!, stages: [{ ...one!, content: null }, { ...two!, content: { nodes, edges } }] }
    const { past } = s()
    tell(there)
    expect([names(), s().past]).toEqual([['Stage 1', '[Stage 2]'], past])
    // Something changed there: it comes, without moving from here.
    tell({ ...there, nodes: [] })
    expect([names(), labels(), s().stages[0]!.content!.nodes.length]).toEqual([['Stage 1', '[Stage 2]'], ['a', 'b'], 0])
  })
  it('does not drop unsaved stages because the open one is empty', () => {
    vi.runAllTimers()
    const id = s().boardId
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    s().selectAll()
    s().removeSelected()
    expect(s().nodes).toHaveLength(0)
    expect(() => s().newBoard()).toThrow()
    expect(s().boardId).toBe(id)
    full.mockRestore()
  })
})

describe('going through the design', () => {
  const zone = (id: string, x: number, y: number, width: number, height: number): BoardNode => ({ ...at('zone', id, x, y), width, height })
  it('finds what comes before and after, also around a loop', () => {
    const edges = [['a', 'b'], ['b', 'c'], ['c', 'd'], ['x', 'c'], ['b', 'y']].map(([source, target]) => ({ id: source! + target, source: source!, target: target! }))
    const { before, after, edges: lines } = traceOf('c', edges)
    expect([[...before].sort(), [...after], [...lines].sort()]).toEqual([['a', 'b', 'x'], ['d'], ['ab', 'bc', 'cd', 'xc']])
    const loop = traceOf('a', [{ id: '1', source: 'a', target: 'b' }, { id: '2', source: 'b', target: 'a' }])
    expect([[...loop.before], [...loop.after]]).toEqual([['b'], ['b']])
  })
  it('reads the zones by rows, and what is inside one right after it', () => {
    const nodes = [zone('low', 0, 600, 900, 200), zone('right', 500, 20, 400, 300), zone('left', 0, 0, 400, 300), zone('in', 20, 60, 100, 100)]
    expect(zonesInOrder(nodes).map((z) => z.id)).toEqual(['left', 'in', 'right', 'low'])
  })
  it('lights a zone with what it holds and the arrows that touch it', () => {
    const nodes = [zone('z', 0, 0, 400, 300), at('source', 'a', 20, 20), at('storage', 'b', 900, 20), at('storage', 'c', 1300, 20)]
    const lit = litZone('z', nodes, [newEdge({ source: 'a', target: 'b' }), newEdge({ source: 'b', target: 'c' })])
    expect([[...lit.nodes], lit.edges.size]).toEqual([['z', 'a'], 1])
  })
})

describe('volume', () => {
  it('reads numbers the way people write them', () => {
    const cases: [string, number | null][] = [
      ['80k', 80_000], ['1.5M', 1.5e6], ['200,000,000', 2e8], ['200.000.000', 2e8], ['1,5', 1.5], ['2 B', 2e9], ['1,234.5', 1234.5], ['0,125', 0.125], ['0.125', 0.125], ['', null], ['0', null], ['many', null], ['1.2.3', null],
    ]
    for (const [text, n] of cases) expect(readNumber(text), text).toBe(n)
  })
  it('adds it up', () => {
    expect(volumeOf({ ...emptyVolume(), count: '80k', size: '1.5', peak: '3' })).toEqual({
      events: '80k/s', speed: '120 MB/s', peak: { events: '240k/s', speed: '360 MB/s' }, day: '10.4 TB', year: '3.78 PB',
    })
    expect(volumeOf({ ...emptyVolume(), count: '200M', per: 'day', size: '500', unit: 'B' })).toMatchObject({ events: '2.31k/s', speed: '1.16 MB/s', day: '100 GB', peak: null })
    expect(volumeOf({ ...emptyVolume(), count: '80k' })).toBeNull()
  })
  it('writes it on an arrow after its label, once', () => {
    const first = withVolume('CDC', { events: '80k/s', speed: '120 MB/s' })
    expect(first).toBe('CDC · 80k events/s · 120 MB/s')
    expect(withVolume(first, { events: '2.31k/s', speed: '1.16 MB/s' })).toBe('CDC · 2.31k events/s · 1.16 MB/s')
    expect(withVolume('', { events: '5/s', speed: '5 KB/s' })).toBe('5 events/s · 5 KB/s')
    expect(withVolume('80k events/s', { events: '80k/s', speed: '120 MB/s' })).toBe('80k events/s · 120 MB/s')
  })
})

describe('files from elsewhere', () => {
  it('makes ids safe for the canvas, and keeps their arrows', () => {
    const b = parseBoard({ nodes: [{ id: '"sales"."orders"' }, { id: 'a\\' }, { id: 7 }], edges: [{ source: '"sales"."orders"', target: 7 }, { source: 'a\\', target: 7 }] })
    expect(b.nodes.map((n) => n.id)).toEqual(['%22sales%22.%22orders%22', 'a%5c', '7'])
    expect(b.edges.map((e) => [e.source, e.target])).toEqual([['%22sales%22.%22orders%22', '7'], ['a%5c', '7']])
    expect(parseBoard(b).nodes).toEqual(b.nodes)
  })
  it('brings absurd positions and sizes back within reach', () => {
    const [n] = parseBoard({ nodes: [{ id: 'a', position: { x: 1e20, y: -1e20 }, width: 1e20, height: 1 }], edges: [] }).nodes
    expect([n!.position, n!.width, n!.height]).toEqual([{ x: 1e6, y: -1e6 }, 1e5, 30])
  })
  it('refuses a file with nothing it can read, but not an empty board', () => {
    expect(() => parseBoard({ nodes: [{ name: 'x' }], edges: [] })).toThrow('not a Pizarra board')
    expect(parseBoard({ nodes: [], edges: [] }).nodes).toEqual([])
  })
})

describe('shortcuts', () => {
  it('names the keys of each system', () => {
    expect(['⌘Z  ⇧⌘Z', '⌘ click', '⌘Enter'].map((k) => keys(k, false))).toEqual(['Ctrl+Z  Ctrl+Shift+Z', 'Ctrl+click', 'Ctrl+Enter'])
    expect(keys('⇧⌘Z', true)).toBe('⇧⌘Z')
  })
})

describe('the Spanish interface', () => {
  afterEach(() => setLanguage('en'))

  /** Every text the code hands to `t`, `tk` or `tParts`, read from the source. */
  const written = () => {
    const found = new Map<string, string>()
    for (const [file, source] of Object.entries(import.meta.glob<string>('./*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }))) {
      if (file.endsWith('.test.ts') || file === './es.ts') continue
      const call = /(?<![\w.])(?:t|tk|tParts)\(\s*(['"`])/g
      for (let m = call.exec(source); m; m = call.exec(source)) {
        let end = call.lastIndex
        while (end < source.length && source[end] !== m[1]) end += source[end] === '\\' ? 2 : 1
        const literal = source.slice(call.lastIndex - 1, end + 1)
        if (m[1] === '`' && literal.includes('${')) continue
        found.set(new Function(`return ${literal}`)() as string, file)
      }
    }
    return found
  }
  /** The texts that are kept in lists and translated where they are shown. */
  const listed = () => [
    ...ASPECTS.flatMap((a) => [a.label, a.question, ...a.options]),
    ...Object.values(ABOUT),
    ...Object.values(NOUNS).flat(),
    ...Object.values(KIND_NAMES),
    ...KEY_KINDS.map(([, name]) => name),
    ...CATALOG.map((g) => g.title),
    ...SHORTCUTS.flat().filter((text) => /[a-z]{3}/i.test(text)),
    ...PROMPTS.flatMap((p) => [p.title, p.body]),
    ...EXAMPLES.map((e) => e.name),
  ]
  /** Names of products and of techniques, which are said the same in Spanish. */
  const SAME = new Set([
    'Delta', 'Iceberg', 'Lakebase', 'DAG', 'Databricks', 'Kafka', 'dbt', 'Embeddings', 'Notebook', 'Genie', 'Agent',
    'Auto Loader', 'Lakeflow Connect', 'Zerobus Ingest', 'Lakeflow Pipelines', 'Lakeflow Jobs', 'Unity Catalog', 'Lakehouse Monitoring',
    'Volume', 'SQL warehouse', 'Model Serving', 'Lakebase Postgres', 'AI/BI Dashboard', 'Feature store', 'Data lake', 'Data warehouse',
    'App', 'PostgreSQL', 'Clickstream', 'CSV · JSON', 'Declarative Pipeline', 'Structured Streaming', 'S3 · ADLS · GCS', 'Delta Lake',
    'Apache Iceberg', 'Apache Hudi', 'Redis', 'SQL Warehouse', 'Expectations', 'Lakeflow Job', 'CDC',
    '< 1 s', '< 1 min', '< 15 min', '< 1 h', '< 24 h',
    '_ingested_at', '_source_file', '_batch_id', '_updated_at', '_is_deleted',
  ])

  it('has every text of the interface in Spanish', () => {
    const missing = [...new Set([...written().keys(), ...listed()])].filter((text) => !(text in ES) && !SAME.has(text))
    expect(missing).toEqual([])
  })

  it('has every icon, component and detail of the catalogue in Spanish, or keeps its name on purpose', () => {
    const texts = [...ICON_CHOICES.map(([, label]) => label), ...CATALOG.flatMap((g) => g.items).flatMap((i) => [i.label, i.sub ?? ''])].filter(Boolean)
    expect([...new Set(texts)].filter((text) => !(text in ES) && !SAME.has(text))).toEqual([])
  })

  it('keeps the pieces that are filled in', () => {
    const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
    expect(Object.entries(ES).filter(([en, es]) => `${holes(en)}` !== `${holes(es)}`)).toEqual([])
  })

  it('translates nothing that is not said anywhere', () => {
    const used = new Set([...written().keys(), ...listed(), ...ICON_CHOICES.map(([, label]) => label), ...CATALOG.flatMap((g) => g.items).flatMap((i) => [i.label, i.sub ?? ''])])
    expect(Object.keys(ES).filter((text) => !used.has(text))).toEqual([])
  })

  it('gives each component of the catalogue a name of its own', () => {
    setLanguage('es')
    for (const group of catalog()) {
      const names = group.items.map((i) => i.label)
      expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([])
    }
    // What a name was in English can be told, for the components that are replaced.
    const all = CATALOG.flatMap((g) => g.items).flatMap((i) => [i.label, i.sub ?? '']).filter((text) => text in ES)
    const back = new Map<string, string>()
    for (const text of all) {
      expect(back.get(ES[text]!) ?? text).toBe(text)
      back.set(ES[text]!, text)
    }
  })

  it('keeps the names of the layers, which is how a table gets its colour', () => {
    setLanguage('es')
    const table = createNode(catalog().flatMap((g) => g.items).find((i) => i.label === 'Tabla Silver')!, { x: 0, y: 0 })
    expect(layerOf(table.data)).toBe('silver')
  })

  it('offers the catalogue in Spanish and still finds it in English', () => {
    setLanguage('es')
    expect(searchCatalog('fuente')[0]!.label).toBe('Fuente')
    expect(searchCatalog('monitorizacion').map((i) => i.label)).toContain('Monitorización')
    expect(searchCatalog('object storage').map((i) => i.label)).toContain('Almacenamiento de objetos')
    expect(createNode(searchCatalog('source')[0]!, { x: 0, y: 0 }).data.label).toBe('Fuente')
  })

  it('replaces a component the same way in both languages', () => {
    setLanguage('es')
    const find = (label: string) => catalog().flatMap((g) => g.items).find((i) => i.label === label)!
    const stock = createNode(find('Tabla Bronze'), { x: 0, y: 0 })
    // A table that was never named takes the name of the one that replaces it.
    expect(dataAs(stock.data, find('Tabla Silver')).label).toBe('Tabla Silver')
    // One with a name of its own keeps it, and the new type goes to its detail.
    const named = { ...stock.data, label: 'pedidos' }
    const next = dataAs(named, find('Tabla Delta'))
    expect(next.label).toBe('pedidos')
    expect(differs(stock.data, find('Tabla Bronze'))).toBe(false)
    expect(differs(stock.data, CATALOG.flatMap((g) => g.items).find((i) => i.label === 'Bronze table')!)).toBe(false)
  })

  it('reads the board back to you in Spanish', () => {
    setLanguage('es')
    s().newBoard()
    expect(s().name).toBe('Tablero sin título')
    s().addNode(createNode({ kind: 'source', label: 'Tienda' }, { x: 0, y: 0 }))
    const checks = reviewBoard(s().nodes, s().edges, {})
    expect(checks.find((c) => c.id === 'has-source')?.text ?? checks[0]!.text).toBe('Hay al menos una fuente')
    const doc = boardMarkdown(toBoard(s()))
    expect(doc).toContain('**Tienda** (Fuente)')
    expect(doc).toContain('## Checklist')
    expect(doc).toContain('- [ ] Planificación – 0 de 1 fuente (falta en: Tienda)')
    flushSave()
  })

  it('writes the volume on an arrow in the language of the app, and reads either', () => {
    setLanguage('es')
    const written = withVolume('', { events: '80k/s', speed: '120 MB/s' })
    expect(written).toBe('80k eventos/s · 120 MB/s')
    // Writing it again replaces it, in whichever language it was written.
    expect(withVolume(`Clics · ${written}`, { events: '5/s', speed: '1 MB/s' })).toBe('Clics · 5 eventos/s · 1 MB/s')
    expect(withVolume('Clics · 80k events/s · 120 MB/s', { events: '5/s', speed: '1 MB/s' })).toBe('Clics · 5 eventos/s · 1 MB/s')
  })
})

describe('what is usual for a piece', () => {
  const item = (label: string) => CATALOG.flatMap((g) => g.items).find((i) => i.label === label)!
  const made = (label: string, id = label) => ({ ...createNode(item(label), { x: 0, y: 0 }), id })
  const stream = (e: BoardEdge): BoardEdge => ({ ...e, data: { ...e.data!, mode: 'stream' } })
  const options = (target: BoardNode | BoardEdge, nodes: BoardNode[] = [], edges: BoardEdge[] = []) =>
    suggestionsFor(target, nodes, edges)?.items.map((s) => `${s.aspect}: ${s.option}`) ?? []

  it('goes by its layer, its kind and the icon it came with', () => {
    expect(options(made('Bronze table'))).toEqual(['load: Append', 'history: Append-only log', 'audit: _ingested_at', 'audit: _source_file'])
    expect(options(made('Silver table'))).toEqual(['load: Merge / upsert', 'quality: Not null', 'quality: Unique key', 'audit: _updated_at'])
    expect(suggestionsFor(made('Gold table'), [], [])?.what).toBe('a gold table')
    expect(options(made('File drop'))).toEqual(['schedule: File arrival'])
    expect(options(made('Kafka topic'))).toEqual(['delivery: At least once', 'delivery: Ordered by key'])
    expect(options(made('Zone'))).toEqual([])
    expect(options(made('Storage'))).toEqual([])
    // A table keeps its layer when it is given a name of its own.
    const named = made('Bronze table')
    expect(options({ ...named, data: { ...named.data, label: 'orders_raw' } })).toHaveLength(4)
  })

  it('only offers options that the decisions have', () => {
    for (const { items } of CATALOG) {
      for (const i of items) {
        for (const s of suggestionsFor(createNode(i, { x: 0, y: 0 }), [], [])?.items ?? []) expect(ASPECTS.find((a) => a.id === s.aspect)!.options).toContain(s.option)
      }
    }
  })

  it('looks at the arrows too', () => {
    const [files, step] = [made('File drop', 'files'), made('Transform', 'step')]
    const arrow = link('files', 'step')
    expect(options(arrow, [files, step], [arrow])).toEqual(['schedule: File arrival'])
    expect(options(stream(arrow), [files, step], [arrow])).toEqual(['schedule: Continuous', 'delivery: At least once'])
    expect(suggestionsFor(step, [files, step], [arrow])?.what).toBe('a batch step')
    expect(suggestionsFor(step, [files, step], [stream(arrow)])?.what).toBe('a streaming step')
  })

  it('leaves out what is written already, and what was decided otherwise', () => {
    const table = made('Bronze table')
    const withAspects = (aspects: BoardNode['data']['aspects']) => ({ ...table, data: { ...table.data, aspects } })
    expect(options(withAspects({ load: { picks: ['Append'], note: '' } }))).toEqual(['history: Append-only log', 'audit: _ingested_at', 'audit: _source_file'])
    expect(options(withAspects({ audit: { picks: ['_ingested_at'], note: '' } }))).toContain('audit: _source_file')
    expect(options(withAspects({ load: { picks: ['Full refresh'], note: '' } }))).not.toContain('load: Append')
    expect(options(withAspects({ load: { picks: [], note: 'truncate and load' } }))).not.toContain('load: Append')
  })

  it('writes several down in one step', () => {
    const table = made('Bronze table', 'b')
    s().addNode(table)
    s().addPicks('b', suggestionsFor(table, [], [])!.items)
    const written = () => s().nodes.find((n) => n.id === 'b')!.data.aspects
    expect(written()).toEqual({
      load: { picks: ['Append'], note: '' },
      history: { picks: ['Append-only log'], note: '' },
      audit: { picks: ['_ingested_at', '_source_file'], note: '' },
    })
    expect(suggestionsFor(s().nodes[0]!, s().nodes, [])).toBeNull()
    s().undo()
    expect(written()).toEqual({})
    flushSave()
  })
})

describe('decisions copied from one piece to others', () => {
  // They stay copied from one board to the next, as with what goes on the clipboard.
  beforeEach(() => useBoard.setState({ copiedAspects: null }))

  it('are written on every piece they are pasted on, over the same decisions only', () => {
    s().addNode(at('storage', 'a', 0, 0))
    s().addNode(at('storage', 'b', 300, 0))
    s().addNode(at('storage', 'c', 600, 0))
    s().connect({ source: 'a', target: 'b', sourceHandle: null, targetHandle: null })
    const arrow = s().edges[0]!.id
    s().setAspect('a', 'retention', { picks: ['90 days'], note: '' })
    s().setAspect('a', 'load', { picks: ['Append'], note: 'nightly' })
    s().setAspect('b', 'load', { picks: ['Full refresh'], note: '' })
    s().setAspect('b', 'access', { picks: ['Table grants'], note: '' })
    const of = (id: string) => [...s().nodes, ...s().edges].find((x) => x.id === id)!.data!.aspects

    expect(s().copiedAspects).toBeNull()
    s().pasteAspects(['b'])
    expect(of('b').retention).toBeUndefined()

    s().copyAspects('a')
    s().pasteAspects(['b', 'c', arrow])
    expect(of('b')).toEqual({ load: { picks: ['Append'], note: 'nightly' }, access: { picks: ['Table grants'], note: '' }, retention: { picks: ['90 days'], note: '' } })
    expect(of('c')).toEqual(of('a'))
    expect(of(arrow)).toEqual(of('a'))
    // One step back takes it off all of them.
    s().undo()
    expect(of('c')).toEqual({})
    expect(of('b').load).toEqual({ picks: ['Full refresh'], note: '' })

    // What was pasted is a copy of its own.
    s().pasteAspects(['c'])
    s().setAspect('c', 'load', { picks: ['Merge / upsert'], note: '' })
    expect(of('a').load).toEqual({ picks: ['Append'], note: 'nightly' })
    expect(s().copiedAspects!.load).toEqual({ picks: ['Append'], note: 'nightly' })
    flushSave()
  })

  it('copies nothing from a piece without decisions, and does nothing when all is there already', () => {
    s().addNode(at('storage', 'a', 0, 0))
    s().addNode(at('storage', 'b', 300, 0))
    s().copyAspects('b')
    expect(s().copiedAspects).toBeNull()
    s().setAspect('a', 'load', { picks: ['Append'], note: '' })
    s().copyAspects('a')
    const steps = s().past.length
    s().pasteAspects(['a'])
    expect(s().past.length).toBe(steps)
    flushSave()
  })
})

describe('the table of the next layer', () => {
  const naming = usualNaming()
  const item = (label: string) => CATALOG.flatMap((g) => g.items).find((i) => i.label === label)!
  const table = (label: string, name: string, id = name) => {
    const made = createNode(item(label), { x: 100, y: 100 })
    return { ...made, id, data: { ...made.data, label: name } }
  }

  it('is named after the one before it', () => {
    expect(nameIn('orders_raw', 'bronze', 'silver', naming)).toBe('orders_curated')
    expect(nameIn('orders_curated', 'silver', 'gold', naming)).toBe('orders_serve')
    expect(nameIn('ORDERS_RAW', 'bronze', 'silver', naming)).toBe('ORDERS_curated')
    expect(nameIn('bronze.orders', 'bronze', 'silver', naming)).toBe('silver.orders')
    expect(nameIn('Bronze table', 'bronze', 'silver', naming)).toBe('Silver table')
    expect(nameIn('SILVER_ORDERS', 'silver', 'gold', naming)).toBe('GOLD_ORDERS')
    // A name that says nothing about its layer gets the ending.
    expect(nameIn('orders', 'bronze', 'silver', naming)).toBe('orders_curated')
    expect(nameIn('', 'bronze', 'silver', naming)).toBe('')
    expect(nameIn('orders_brz', 'bronze', 'silver', { bronze: '_brz', silver: '_slv', gold: '' })).toBe('orders_slv')
    expect(nameIn('orders_slv', 'silver', 'gold', { bronze: '_brz', silver: '_slv', gold: '' })).toBe('orders')
  })

  it('goes by what the table says, or else by how its name ends', () => {
    expect(layerIn(table('Bronze table', 'orders').data, naming)).toBe('bronze')
    expect(layerIn(table('Storage', 'orders_raw').data, naming)).toBe('bronze')
    expect(layerIn(table('Storage', 'orders_curated').data, naming)).toBe('silver')
    expect(layerIn(table('Storage', 'orders').data, naming)).toBeNull()
    expect(layerIn({ ...table('Storage', 'orders_raw').data, kind: 'transform' }, naming)).toBeNull()
    expect(layerIn(table('Storage', 'orders_raw').data, { ...naming, bronze: '' })).toBeNull()
  })

  it('is added at its right, connected, with its columns and its shape', () => {
    const bronze = { ...table('Bronze table', 'orders_raw', 'b'), type: 'tile' as const }
    s().addNode({ ...bronze, data: { ...bronze.data, columns: 'order_id bigint pk' } })
    expect(s().addNextLayer('b')).toBe(true)
    const silver = s().nodes[1]!
    expect(silver.data).toMatchObject({ kind: 'storage', label: 'orders_curated', sub: 'Silver · cleaned', columns: 'order_id bigint pk' })
    expect(silver.type).toBe('tile')
    expect(silver.position.x).toBeGreaterThan(bronze.position.x + 120)
    expect(silver.position.y).toBe(bronze.position.y)
    expect(s().edges).toHaveLength(1)
    expect(s().edges[0]).toMatchObject({ source: 'b', target: silver.id })
    // Selected and with its name open, to write another over it.
    expect(silver.selected).toBe(true)
    expect(s().editing).toBe(silver.id)

    expect(s().addNextLayer(silver.id)).toBe(true)
    const gold = s().nodes[2]!
    expect(gold.data).toMatchObject({ label: 'orders_serve', sub: 'Gold · business' })
    expect(s().addNextLayer(gold.id)).toBe(false)
    expect(s().nodes).toHaveLength(3)

    // A second one from the same table does not land on the first.
    s().addNextLayer('b')
    const again = s().nodes[3]!
    expect(again.position.y).toBeGreaterThan(silver.position.y)
    s().undo()
    expect(s().nodes).toHaveLength(3)
    expect(s().edges).toHaveLength(2)
    flushSave()
  })

  it('is not offered for what is not a table of a layer', () => {
    s().addNode(table('Storage', 'orders', 'plain'))
    s().addNode(at('transform', 'step', 400, 0))
    expect(s().addNextLayer('plain')).toBe(false)
    expect(s().addNextLayer('step')).toBe(false)
    expect(s().addNextLayer('nothing')).toBe(false)
    expect(nextTable(s().nodes[0]!, s().nodes, naming)).toBeNull()
    flushSave()
  })

  it('keeps the endings with the board', () => {
    s().setNaming({ silver: '_clean' })
    s().addNode(table('Storage', 'orders_raw', 'b'))
    s().addNextLayer('b')
    expect(s().nodes[1]!.data.label).toBe('orders_clean')
    const file = JSON.parse(JSON.stringify(toBoard(s())))
    expect(file.naming).toEqual({ bronze: '_raw', silver: '_clean', gold: '_serve' })
    expect(parseBoard(file).naming).toEqual(file.naming)
    // A file from before there were endings gets the usual ones, and what is not an ending is not kept.
    expect(parseBoard({ ...file, naming: undefined }).naming).toEqual(naming)
    expect(parseBoard({ ...file, naming: { bronze: 7, silver: ' _s v\n', gold: '' } }).naming).toEqual({ bronze: '_raw', silver: '_sv', gold: '' })
    flushSave()
  })
})

describe('a component let go of on an arrow', () => {
  const draw = () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('storage', 'b', 600, 0))
    s().connect({ source: 'a', target: 'b', sourceHandle: 'right', targetHandle: 'left' })
    const id = s().edges[0]!.id
    s().patchEdge(id, { label: 'orders', mode: 'stream', line: 'curved' })
    s().setAspect(id, 'delivery', { picks: ['At least once'], note: '' })
    return id
  }

  it('goes in the middle of it, and the arrow goes through it', () => {
    const id = draw()
    expect(s().splitEdge(id, at('transform', 't', 250, 90))).toBe(true)
    const [first, second] = s().edges
    expect(s().edges).toHaveLength(2)
    // The half that comes from where it came keeps what it said.
    expect(first).toMatchObject({ id, source: 'a', target: 't', sourceHandle: 'right', targetHandle: 'left' })
    expect(first!.data).toMatchObject({ label: 'orders', mode: 'stream', line: 'curved', aspects: { delivery: { picks: ['At least once'], note: '' } } })
    expect(second).toMatchObject({ source: 't', target: 'b', sourceHandle: 'right', targetHandle: 'left' })
    expect(second!.data).toEqual({ label: '', mode: 'stream', line: 'curved', aspects: {} })
    // In the row of the two it stands between, with its name open.
    const t = s().nodes.find((n) => n.id === 't')!
    expect(t.position).toEqual({ x: 250, y: 0 })
    expect(t.selected).toBe(true)
    expect(s().editing).toBe('t')
    s().undo()
    expect(s().nodes.map((n) => n.id)).toEqual(['a', 'b'])
    expect(s().edges).toHaveLength(1)
    expect(s().edges[0]).toMatchObject({ id, source: 'a', target: 'b', targetHandle: 'left' })
    flushSave()
  })

  it('stays where it was let go of when the two are not in a row, and follows an upright arrow', () => {
    s().addNode(at('source', 'a', 0, 0))
    s().addNode(at('storage', 'b', 0, 400))
    s().connect({ source: 'a', target: 'b', sourceHandle: 'bottom', targetHandle: 'top' })
    s().splitEdge(s().edges[0]!.id, at('transform', 't', 30, 200))
    expect(s().nodes.find((n) => n.id === 't')!.position).toEqual({ x: 30, y: 200 })
    expect(s().edges[0]).toMatchObject({ source: 'a', target: 't', sourceHandle: 'bottom', targetHandle: 'top' })
    expect(s().edges[1]).toMatchObject({ source: 't', target: 'b', sourceHandle: 'bottom', targetHandle: 'top' })
    flushSave()
  })

  it('is not for zones or notes, nor for an arrow that is gone', () => {
    const id = draw()
    const steps = s().past.length
    expect(s().splitEdge(id, at('zone', 'z', 0, 0))).toBe(false)
    expect(s().splitEdge(id, at('note', 'n', 0, 0))).toBe(false)
    expect(s().splitEdge('gone', at('transform', 't', 0, 0))).toBe(false)
    expect(s().past.length).toBe(steps)
    expect(s().edges).toHaveLength(1)
    flushSave()
  })
})

describe('a selection repeated for other names', () => {
  const naming = usualNaming()
  const named = (kind: BoardNode['data']['kind'], id: string, x: number, label: string) => {
    const n = at(kind, id, x, 0)
    return { ...n, data: { ...n.data, label } }
  }

  it('guesses what the selection is about', () => {
    const nodes = [named('storage', 'a', 0, 'orders_raw'), named('transform', 't', 300, 'Clean orders'), named('storage', 'b', 600, 'orders_curated')]
    expect(commonName(nodes, naming)).toBe('orders')
    expect(commonName([named('storage', 'a', 0, 'bronze.customers'), named('storage', 'b', 0, 'silver.customers')], naming)).toBe('customers')
    expect(commonName([named('storage', 'a', 0, 'Bronze table')], naming)).toBe('')
    expect(commonName([], naming)).toBe('')
    // A zone and a note say other things.
    expect(commonName([named('zone', 'z', 0, 'Ingest ingest'), named('storage', 'a', 0, 'orders_raw')], naming)).toBe('orders')
  })

  it('replaces a name where it stands as a word, written the way it was', () => {
    expect(renamed('orders_raw', 'orders', 'customers')).toBe('customers_raw')
    expect(renamed('Clean Orders, then ORDERS and orders', 'orders', 'customers')).toBe('Clean Customers, then CUSTOMERS and customers')
    expect(renamed('reorders order_id', 'orders', 'customers')).toBe('reorders order_id')
    expect(renamed('bronze.orders', 'Orders', 'customers')).toBe('bronze.customers')
    expect(renamed('a.b (c)', 'a.b', 'x')).toBe('x (c)')
    expect(renamed('orders', '', 'customers')).toBe('orders')
    expect(namesIn(' customers, products;customers\n stock ,, ')).toEqual(['customers', 'products', 'stock'])
  })

  it('adds a copy for each name, below, with its arrows and everything written about the new name', () => {
    s().addNode({ ...named('storage', 'a', 0, 'orders_raw'), data: { ...named('storage', 'a', 0, 'orders_raw').data, columns: 'orders_id bigint', text: 'All the Orders' } })
    s().addNode(named('transform', 't', 300, 'Clean orders'))
    s().addNode(named('storage', 'b', 600, 'orders_curated'))
    s().addNode(named('consumer', 'c', 900, 'Dashboard'))
    s().connect({ source: 'a', target: 't', sourceHandle: null, targetHandle: null })
    s().connect({ source: 't', target: 'b', sourceHandle: null, targetHandle: null })
    s().connect({ source: 'b', target: 'c', sourceHandle: null, targetHandle: null })
    s().patchEdge(s().edges[0]!.id, { label: 'new orders', mode: 'stream' })
    s().setAspect('b', 'load', { picks: ['Merge / upsert'], note: 'by orders key' })
    s().select(['a', 't', 'b'])

    expect(s().repeatFor('orders', ['customers', 'products'])).toBe(2)
    expect(s().nodes).toHaveLength(10)
    // Only the arrows among what was selected.
    expect(s().edges).toHaveLength(7)
    const copies = s().nodes.filter((n) => n.selected)
    expect(copies.map((n) => n.data.label)).toEqual(['customers_raw', 'Clean customers', 'customers_curated', 'products_raw', 'Clean products', 'products_curated'])
    expect(copies[0]!.data).toMatchObject({ columns: 'customers_id bigint', text: 'All the Customers' })
    expect(copies[2]!.data.aspects.load).toEqual({ picks: ['Merge / upsert'], note: 'by customers key' })
    const first = s().edges.find((e) => e.source === copies[0]!.id)!
    expect(first.target).toBe(copies[1]!.id)
    expect(first.data).toMatchObject({ label: 'new customers', mode: 'stream' })
    // Each one in a row of its own, under the one before.
    const rows = [...new Set(s().nodes.map((n) => n.position.y))]
    expect(rows).toHaveLength(3)
    expect(copies[3]!.position.y - copies[0]!.position.y).toBe(copies[0]!.position.y)
    expect(copies[0]!.position.x).toBe(0)
    // The original is as it was, and one step back takes all the copies away.
    expect(s().nodes[0]!.data.label).toBe('orders_raw')
    s().undo()
    expect(s().nodes).toHaveLength(4)
    expect(s().edges).toHaveLength(3)
    flushSave()
  })

  it('does nothing without a selection, a name or new names', () => {
    s().addNode(named('storage', 'a', 0, 'orders_raw'))
    const steps = s().past.length
    expect(s().repeatFor('orders', [])).toBe(0)
    expect(s().repeatFor(' ', ['customers'])).toBe(0)
    s().select([])
    expect(s().repeatFor('orders', ['customers'])).toBe(0)
    expect(s().past.length).toBe(steps)
    flushSave()
  })
})
