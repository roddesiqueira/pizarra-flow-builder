import { t } from './i18n'
import { type Aspects, type AspectId, ASPECT_BY_ID, type BoardEdge, type BoardNode, centreInside, hasAspect } from './model'

/** `each`: asked of every piece it applies to. `once`: enough anywhere. `extra`: not asked for. */
export type CheckGroup = 'shape' | 'each' | 'once' | 'extra'

export type Check = {
  id: string
  group: CheckGroup
  ok: boolean
  text: string
  /** One line on what it is about. */
  about: string
  /** How many of the pieces it is asked of have an answer. */
  count?: string
  /** Where to look: what is missing it or, when nothing is, where it is written. */
  nodeIds?: string[]
  edgeIds?: string[]
  /** It is only written down for the whole design, as older boards could. */
  onBoard?: boolean
  aspect?: AspectId
}

export const ABOUT: Record<AspectId, string> = {
  schedule: 'What brings in the data of each source: a time, a new file, a stream.',
  errors: 'What each step does when it fails halfway.',
  load: 'How new data gets into each store: added, merged or replaced.',
  freshness: 'How old the data can be when each consumer reads it.',
  delivery: 'Whether a retry can lose, repeat or reorder records.',
  late: 'What each streaming step does with events that arrive late.',
  quality: 'What must be true before anyone uses the data.',
  access: 'Who can see the data, and what is hidden from them.',
  alerting: 'Who finds out when something breaks, and how soon.',
  parallelism: 'How it copes with more data, and where it would get stuck.',
  history: 'Whether you can tell what the data looked like last month.',
  retention: 'How long the data is kept, and what happens to it afterwards.',
  audit: 'Columns that tell where each row came from and when it changed.',
}
/** What each question is asked of: one, and several. */
export const NOUNS = {
  source: ['source', 'sources'], step: ['step', 'steps'], store: ['store', 'stores'], consumer: ['consumer', 'consumers'],
  stream: ['stream', 'streams'], streaming: ['streaming step', 'streaming steps'],
} satisfies Record<string, [one: string, many: string]>
const ONCE: AspectId[] = ['quality', 'access', 'alerting']
const EXTRA: AspectId[] = ['parallelism', 'history', 'retention', 'audit']

const COMPONENTS = new Set(['source', 'transform', 'storage', 'quality', 'consumer', 'queue'])

/**
 * Catalogs, access control, monitoring and orchestrators (by the icon they come with) look after the whole
 * design, so they may stand beside the flow without an arrow.
 */
const BESIDE = new Set(['lock', 'key', 'line', 'calendar', 'dag'])
const standsBeside = ({ data }: BoardNode) => (data.kind === 'quality' || data.kind === 'transform') && BESIDE.has(data.icon)

/** Looks at the shape of the drawing, not at whether the design is good. */
export function reviewBoard(nodes: BoardNode[], allEdges: BoardEdge[], aspects: Aspects): Check[] {
  // An arrow to a note explains something; no data flows through it.
  const notes = new Set(nodes.filter((n) => n.type === 'note').map((n) => n.id))
  const edges = allEdges.filter((e) => !notes.has(e.source) && !notes.has(e.target))
  const parts = nodes.filter((n) => COMPONENTS.has(n.data.kind))
  const of = (kind: string) => parts.filter((n) => n.data.kind === kind)
  const linked = new Set(edges.flatMap((e) => [e.source, e.target]))

  const next = new Map<string, string[]>()
  for (const e of edges) next.set(e.source, [...(next.get(e.source) ?? []), e.target])
  const consumers = new Set(of('consumer').map((n) => n.id))
  const reachesConsumer = (start: string) => {
    const seen = new Set([start])
    const todo = [start]
    while (todo.length) {
      const id = todo.pop()!
      if (consumers.has(id)) return true
      for (const to of next.get(id) ?? []) {
        if (seen.has(to)) continue
        seen.add(to)
        todo.push(to)
      }
    }
    return false
  }

  const inFlow = parts.filter((n) => linked.has(n.id) || !standsBeside(n))
  const loose = inFlow.filter((n) => !linked.has(n.id))
  const deadEnds = of('source').filter((n) => !reachesConsumer(n.id))
  const sources = of('source').length

  const shape: Check[] = [
    { id: 'source', group: 'shape', ok: sources > 0, text: t('There is at least one source'), about: t('Where the data comes from: an app, files, an API.') },
    { id: 'storage', group: 'shape', ok: of('storage').length > 0, text: t('Data is stored somewhere'), about: t('A table, a lake or a database that keeps it.') },
    { id: 'consumer', group: 'shape', ok: consumers.size > 0, text: t('Someone consumes the result'), about: t('A dashboard, a model, an app or a team.') },
    {
      id: 'loose',
      group: 'shape',
      ok: inFlow.length > 0 && loose.length === 0,
      text: loose.length > 1 ? t('{n} components not connected', { n: loose.length }) : loose.length ? t('1 component not connected') : t('Every component is connected'),
      about: t('Only catalogs, access control, monitoring and orchestrators can go without an arrow.'),
      nodeIds: loose.map((n) => n.id),
    },
    {
      id: 'paths',
      group: 'shape',
      ok: sources > 0 && deadEnds.length === 0,
      text: deadEnds.length > 1
        ? t('{n} sources never reach a consumer', { n: deadEnds.length })
        : deadEnds.length ? t('1 source never reaches a consumer') : t('Every source reaches a consumer'),
      about: t('Following the arrows, all the data ends up being used.'),
      nodeIds: deadEnds.map((n) => n.id),
    },
  ]

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const onArrow = (e: BoardEdge, aspect: AspectId) => hasAspect(e.data?.aspects[aspect])
  const into = (id: string) => edges.filter((e) => e.target === id)
  const outOf = (id: string) => edges.filter((e) => e.source === id)
  const isStream = (e: BoardEdge) => e.data?.mode === 'stream'
  const isControl = (e: BoardEdge) => e.data?.mode === 'control'
  const zones = nodes.filter((n) => n.type === 'zone')
  const overAll = parts.filter((n) => !linked.has(n.id) && standsBeside(n))
  const answers = new Map<string, BoardNode[]>()
  /** Who can answer for a component: itself, the zones it is in, and what runs it or looks after it. */
  const answering = (id: string) => {
    let who = answers.get(id)
    if (!who) {
      const n = byId.get(id)
      const runs = into(id).flatMap((e) => {
        const from = byId.get(e.source)
        return from && (isControl(e) || standsBeside(from)) ? [from] : []
      })
      who = n ? [n, ...zones.filter((z) => centreInside(n, z)), ...runs, ...overAll] : []
      answers.set(id, who)
    }
    return who
  }
  const says = (id: string, aspect: AspectId) => hasAspect(aspects[aspect]) || answering(id).some((n) => hasAspect(n.data.aspects[aspect]))
  /** What a consumer reads from, also through other consumers: a dashboard behind a warehouse. */
  const readsFresh = (id: string) => {
    const seen = new Set([id])
    for (const at of seen) {
      if (says(at, 'freshness')) return true
      if (!consumers.has(at)) continue
      for (const e of into(at)) {
        if (onArrow(e, 'freshness')) return true
        seen.add(e.source)
      }
    }
    return false
  }

  /** Where it is written down. */
  const written = (aspect: AspectId) => ({
    nodeIds: nodes.filter((n) => hasAspect(n.data.aspects[aspect])).map((n) => n.id),
    edgeIds: allEdges.filter((e) => onArrow(e, aspect)).map((e) => e.id),
  })
  /** One question asked of several pieces. It is left out when there is none to ask it of. */
  const each = (aspect: AspectId, noun: [one: string, many: string], asked: { id: string }[], answered: (id: string) => boolean): Check[] => {
    if (!asked.length) return []
    const missing = asked.filter((x) => !answered(x.id))
    const at = written(aspect)
    const nowhere = !at.nodeIds.length && !at.edgeIds.length
    const onBoard = nowhere && hasAspect(aspects[aspect])
    const go = (missing.length ? missing : asked).map((x) => x.id)
    return [
      {
        id: aspect,
        aspect,
        group: 'each',
        ok: !missing.length,
        text: t(ASPECT_BY_ID[aspect].label),
        about: t(ABOUT[aspect]),
        count: t('{done} of {all} {what}', { done: asked.length - missing.length, all: asked.length, what: t(noun[asked.length > 1 ? 1 : 0]) }),
        ...(onBoard ? { onBoard } : missing.length || nowhere ? { nodeIds: go.filter((id) => byId.has(id)), edgeIds: go.filter((id) => !byId.has(id)) } : at),
      },
    ]
  }
  const streams = edges.filter(isStream)
  const edgeById = new Map(edges.map((e) => [e.id, e]))
  // What only starts others is not a step of its own.
  const steps = inFlow.filter((n) => n.data.kind === 'transform' && !(standsBeside(n) && [...into(n.id), ...outOf(n.id)].every(isControl)))
  // A warehouse in front of a dashboard is not where the data is read.
  const readers = of('consumer').filter((n) => !outOf(n.id).some((e) => !isControl(e) && consumers.has(e.target)))
  // People write a decision on the piece or on what is next to it, so both count.
  const perPiece = [
    ...each('schedule', NOUNS.source, of('source'), (id) =>
      says(id, 'schedule') || outOf(id).some((e) => isStream(e) || onArrow(e, 'schedule') || says(e.target, 'schedule'))),
    ...each('errors', NOUNS.step, steps, (id) =>
      says(id, 'errors') || [...into(id), ...outOf(id)].some((e) => onArrow(e, 'errors'))),
    ...each('load', NOUNS.store, of('storage').filter((n) => into(n.id).some((e) => !isControl(e))), (id) =>
      says(id, 'load') || into(id).some((e) => onArrow(e, 'load') || says(e.source, 'load'))),
    ...each('freshness', NOUNS.consumer, readers.length ? readers : of('consumer'), readsFresh),
    ...each('delivery', NOUNS.stream, streams, (id) => {
      const e = edgeById.get(id)!
      return onArrow(e, 'delivery') || says(e.source, 'delivery') || says(e.target, 'delivery')
    }),
    ...each('late', NOUNS.streaming, steps.filter((n) => into(n.id).some(isStream)), (id) =>
      says(id, 'late') || into(id).some((e) => onArrow(e, 'late'))),
  ]
  const anywhere = (group: 'once' | 'extra') => (aspect: AspectId): Check => {
    const at = written(aspect)
    const drawn = at.nodeIds.length + at.edgeIds.length > 0
    const onBoard = !drawn && hasAspect(aspects[aspect])
    return { id: aspect, aspect, group, ok: drawn || onBoard, text: t(ASPECT_BY_ID[aspect].label), about: t(ABOUT[aspect]), ...at, onBoard }
  }
  return [...shape, ...perPiece, ...ONCE.map(anywhere('once')), ...EXTRA.map(anywhere('extra'))]
}
