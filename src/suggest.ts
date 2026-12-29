import { tk } from './i18n'
import { layerIn } from './layers'
import { type AspectId, type Aspects, ASPECT_BY_ID, type BoardEdge, type BoardNode, type Naming, usualNaming } from './model'

export type Suggestion = { aspect: AspectId; option: string }
/** `what` names the kind of thing the decisions are usual for, in English: it is translated where it is shown. */
export type Suggested = { what: string; items: Suggestion[] }

type Usual = [what: string, picks: Partial<Record<AspectId, string[]>>]

/* What is usually decided for each kind of piece. A starting point to accept or not, never written on its own. */
const BRONZE: Usual = [tk('a bronze table'), { load: ['Append'], history: ['Append-only log'], audit: ['_ingested_at', '_source_file'] }]
const SILVER: Usual = [tk('a silver table'), { load: ['Merge / upsert'], quality: ['Not null', 'Unique key'], audit: ['_updated_at'] }]
const GOLD: Usual = [tk('a gold table'), { load: ['Overwrite partitions'], access: ['Table grants'] }]
const FILES: Usual = [tk('a source of files'), { schedule: ['File arrival'] }]
const EVENTS: Usual = [tk('a source of events'), { schedule: ['Continuous'] }]
const DATABASE: Usual = [tk('an application database'), { load: ['CDC'] }]
const QUEUE: Usual = [tk('a queue'), { delivery: ['At least once', 'Ordered by key'] }]
const STREAMING: Usual = [tk('a streaming step'), { late: ['Watermark'], errors: ['Checkpoint & resume'] }]
const ORCHESTRATOR: Usual = [tk('an orchestrator'), { errors: ['Retry with backoff'], alerting: ['Job failure'] }]
const FILE_LOADER: Usual = [tk('a step that loads files'), { schedule: ['File arrival'], errors: ['Checkpoint & resume'] }]
const BATCH: Usual = [tk('a batch step'), { errors: ['Retry with backoff'] }]
const MONITORING: Usual = [tk('monitoring'), { alerting: ['Job failure', 'Freshness breach'] }]
const ACCESS: Usual = [tk('access control'), { access: ['Table grants', 'PII tags'] }]
const CHECK: Usual = [tk('a quality check'), { quality: ['Not null', 'Unique key'], errors: ['Quarantine table'] }]
const DASHBOARD: Usual = [tk('a dashboard'), { freshness: ['< 24 h'] }]
const STREAM: Usual = [tk('a stream'), { schedule: ['Continuous'], delivery: ['At least once'] }]
const FILE_ARROW: Usual = [tk('an arrow that brings files'), { schedule: ['File arrival'] }]

/** The icon a component came with tells what it is in any language, also after it is given a name. */
function usualFor(target: BoardNode | BoardEdge, nodes: BoardNode[], edges: BoardEdge[], naming: Naming): Usual | null {
  if ('source' in target) {
    if (target.data?.mode === 'stream') return STREAM
    const from = nodes.find((n) => n.id === target.source)
    return target.data?.mode === 'batch' && from?.data.kind === 'source' && from.data.icon === 'file' ? FILE_ARROW : null
  }
  const { kind, icon } = target.data
  if (kind === 'storage') return { bronze: BRONZE, silver: SILVER, gold: GOLD, none: null }[layerIn(target.data, naming) ?? 'none']
  if (kind === 'source') return icon === 'file' ? FILES : icon === 'click' || icon === 'chip' ? EVENTS : icon === 'database' ? DATABASE : null
  if (kind === 'queue') return icon === 'inbox' ? null : QUEUE
  if (kind === 'transform') {
    if (icon === 'calendar' || icon === 'dag') return ORCHESTRATOR
    if (icon === 'radio' || edges.some((e) => e.target === target.id && e.data?.mode === 'stream')) return STREAMING
    return icon === 'cloudUpload' ? FILE_LOADER : BATCH
  }
  if (kind === 'quality') return icon === 'line' ? MONITORING : icon === 'key' || icon === 'lock' ? ACCESS : CHECK
  if (kind === 'consumer') return icon === 'chart' || icon === 'bars' ? DASHBOARD : null
  return null
}

/**
 * The decisions that are usual for this piece and not written on it yet. A decision that already says something
 * else is left alone: whoever wrote it has decided.
 */
export function suggestionsFor(target: BoardNode | BoardEdge, nodes: BoardNode[], edges: BoardEdge[], naming: Naming = usualNaming()): Suggested | null {
  const usual = usualFor(target, nodes, edges, naming)
  if (!usual) return null
  const written: Aspects = target.data?.aspects ?? {}
  const items = (Object.entries(usual[1]) as [AspectId, string[]][]).flatMap(([aspect, options]) => {
    const has = written[aspect]
    if (has?.note.trim() || has?.picks.some((p) => !options.includes(p))) return []
    return options.filter((o) => ASPECT_BY_ID[aspect].options.includes(o) && !has?.picks.includes(o)).map((option) => ({ aspect, option }))
  })
  return items.length ? { what: usual[0], items } : null
}
