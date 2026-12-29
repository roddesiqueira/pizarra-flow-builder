import type { Edge, Node } from '@xyflow/react'
import { language, t } from './i18n'
import { emptyVolume, PERIODS, SIZES, type Volume } from './volume'

export type Kind =
  | 'source'
  | 'transform'
  | 'storage'
  | 'quality'
  | 'consumer'
  | 'queue'
  | 'box'
  | 'note'
  | 'zone'

export const KINDS: Kind[] = [
  'source', 'transform', 'storage', 'quality', 'consumer', 'queue', 'box', 'note', 'zone',
]

/** What each kind is called. */
export const KIND_NAMES: Record<Kind, string> = {
  source: 'Source', transform: 'Transform', storage: 'Storage', quality: 'Quality', consumer: 'Consumer', queue: 'Queue',
  box: 'Box', note: 'Note', zone: 'Zone',
}

/** How a kind is drawn. Several kinds share one renderer. */
export type Shape = 'wide' | 'tile' | 'box' | 'note' | 'zone'

/** The shape each kind starts with. Components and boxes can take another of `CARD_SHAPES`; the one they have is their `type`. */
export const SHAPE: Record<Kind, Shape> = {
  source: 'wide',
  storage: 'wide',
  transform: 'tile',
  quality: 'tile',
  consumer: 'tile',
  queue: 'tile',
  box: 'box',
  note: 'note',
  zone: 'zone',
}

export type CardShape = 'wide' | 'tile' | 'box'
export const CARD_SHAPES: CardShape[] = ['wide', 'tile', 'box']
/** Notes and zones are something else: they only have their own shape. */
export const canReshape = ({ kind }: { kind: Kind }) => kind !== 'note' && kind !== 'zone'

export type Tint = 'grey' | 'bronze' | 'silver' | 'gold' | 'amber' | 'green' | 'blue' | 'pink' | 'violet'
export const TINTS: Tint[] = ['grey', 'bronze', 'silver', 'gold', 'amber', 'green', 'blue', 'pink', 'violet']

type Named = { kind: Kind; label: string; sub?: string; colour?: Tint | '' }

export type Layer = 'bronze' | 'silver' | 'gold'
export const LAYERS: Layer[] = ['bronze', 'silver', 'gold']
/** How the tables of each layer end their names on a board: `orders_raw`, `orders_curated`, `orders_serve`. See layers.ts. */
export type Naming = Record<Layer, string>
export const usualNaming = (): Naming => ({ bronze: '_raw', silver: '_curated', gold: '_serve' })

/** The medallion layer a table says it belongs to: `bronze.orders`, `gold_revenue`, “Silver table”… */
export function layerOf({ kind, label, sub = '' }: Named): Layer | null {
  if (kind !== 'storage') return null
  const find = (text: string) => /(?:^|[^a-z])(bronze|silver|gold)(?![a-z])/.exec(text.toLowerCase())?.[1]
  return ((find(label) ?? find(sub)) as Layer | undefined) ?? null
}

/** The classes that give a component its colour, wherever it is drawn: the one picked for it, or its layer's, or its kind's. */
export function colourOf(item: Named) {
  const layer = layerOf(item)
  return [`kind-${item.kind}`, item.colour ? `tint-${item.colour}` : layer && `layer-${layer}`].filter(Boolean).join(' ')
}

/** How a whole board is drawn. It changes nothing in the design itself. */
export type Look = {
  decisions: boolean
  columns: boolean
  /** The second line of the components and the description of the zones. */
  details: boolean
  colours: 'kind' | 'layers' | 'grey'
  legend: boolean
  dots: boolean
  snap: boolean
  /** What is dragged stops in line with what is around it. */
  guides: boolean
  /** Arrows go around the components in their way. */
  around: boolean
}
export const usualLook = (): Look => ({
  decisions: true, columns: true, details: true, colours: 'kind', legend: false, dots: true, snap: true, guides: true, around: true,
})

export type AspectId =
  | 'schedule'
  | 'freshness'
  | 'delivery'
  | 'load'
  | 'parallelism'
  | 'history'
  | 'retention'
  | 'late'
  | 'errors'
  | 'alerting'
  | 'quality'
  | 'access'
  | 'audit'

export type AspectValue = { picks: string[]; note: string }
export type Aspects = Partial<Record<AspectId, AspectValue>>

export type AspectDef = { id: AspectId; label: string; question: string; options: string[] }

export const ASPECTS: AspectDef[] = [
  {
    id: 'schedule',
    label: 'Schedule',
    question: 'What makes it run?',
    options: ['Continuous', 'Every 5 min', 'Hourly', 'Daily', 'File arrival', 'Table update', 'On demand'],
  },
  {
    id: 'freshness',
    label: 'Freshness',
    question: 'How old can the data be when someone reads it?',
    options: ['< 1 s', '< 1 min', '< 15 min', '< 1 h', '< 24 h'],
  },
  {
    id: 'delivery',
    label: 'Delivery',
    question: 'What happens to a record on retry?',
    options: ['At most once', 'At least once', 'Exactly once', 'Idempotent writes', 'Ordered by key'],
  },
  {
    id: 'load',
    label: 'Load strategy',
    question: 'How does new data land in the target?',
    options: ['Full refresh', 'Append', 'Merge / upsert', 'CDC', 'Overwrite partitions'],
  },
  {
    id: 'parallelism',
    label: 'Parallelism',
    question: 'What lets it scale out, and what is the hot spot?',
    options: ['Partition by key', 'Autoscaling', 'Salt skewed keys', 'Broadcast join', 'Liquid clustering'],
  },
  {
    id: 'history',
    label: 'History',
    question: 'Can you answer “what did this look like last month?”',
    options: ['SCD type 1', 'SCD type 2', 'Snapshots', 'Append-only log', 'Time travel'],
  },
  {
    id: 'retention',
    label: 'Retention',
    question: 'How long do you keep the data, and what happens to it after that?',
    options: ['30 days', '90 days', '1 year', '7 years', 'Delete expired rows', 'Drop old partitions', 'Archive to cold storage', 'Erase on request'],
  },
  {
    id: 'late',
    label: 'Late data',
    question: 'What happens to events that arrive after the window closed?',
    options: ['Watermark', 'Reprocess window', 'Backfill job', 'Side table', 'Drop late events'],
  },
  {
    id: 'errors',
    label: 'Error handling',
    question: 'What happens when it fails halfway?',
    options: ['Retry with backoff', 'Dead-letter queue', 'Checkpoint & resume', 'Quarantine table', 'Fail fast'],
  },
  {
    id: 'alerting',
    label: 'Alerting',
    question: 'Who finds out, and how soon?',
    options: ['Job failure', 'Freshness breach', 'Volume anomaly', 'Schema drift', 'Consumer lag', 'Page on-call'],
  },
  {
    id: 'quality',
    label: 'Data quality',
    question: 'What must be true before anyone uses this data?',
    options: ['Not null', 'Unique key', 'Value range', 'Referential integrity', 'Row count match'],
  },
  {
    id: 'access',
    label: 'Access control',
    question: 'Who can see it, and what is hidden from them?',
    options: ['Table grants', 'Row filters', 'Column masks', 'PII tags', 'Service principal'],
  },
  {
    id: 'audit',
    label: 'Audit columns',
    question: 'What does each row say about where it came from and when it changed?',
    // Names of columns: they are written the same in every language.
    options: ['_ingested_at', '_source_file', '_batch_id', '_updated_at', '_is_deleted'],
  },
]

export const ASPECT_BY_ID = Object.fromEntries(ASPECTS.map((a) => [a.id, a])) as Record<AspectId, AspectDef>

export type NodeData = {
  kind: Kind
  label: string
  /** Second line on wide cards; tag on zones. */
  sub: string
  /** Icon name from icons.tsx. Falls back to the kind's icon. */
  icon: string
  /** The description, of several lines. Notes have only their label. */
  text: string
  /** One column per line: `order_id bigint pk`. */
  columns: string
  /** Of boxes, notes and zones. */
  tint: Tint
  /** Of the rest. Empty: the one that goes with its kind. Older files have a `tint` here that was never drawn. */
  colour: Tint | ''
  aspects: Aspects
}
export type BoardNode = Node<NodeData, Shape>

export type FlowMode = 'batch' | 'stream' | 'control'
/** `elbow` is made of right angles. */
export type EdgeLine = 'curved' | 'elbow'
export type EdgeData = { label: string; mode: FlowMode; line: EdgeLine; aspects: Aspects }
export type BoardEdge = Edge<EdgeData, 'flow'>

export type Practice = { prompt: string; notes: string; minutes: number; volume: Volume }

export type Content = { nodes: BoardNode[]; edges: BoardEdge[] }
/** A version of the design. The open one has no content here: it is the board itself. */
export type Stage = { id: string; name: string; content: Content | null }

export type Board = {
  version: 1
  id: string
  name: string
  updatedAt: number
  nodes: BoardNode[]
  edges: BoardEdge[]
  aspects: Aspects
  /** None, or two or more, with only the open one empty. */
  stages: Stage[]
  look: Look
  practice: Practice
  naming: Naming
}

export type CatalogItem = {
  kind: Kind
  label: string
  sub?: string
  icon?: string
  tint?: Tint
  keywords?: string
  /** A Databricks product. Only the lists show it. */
  databricks?: true
}
export type CatalogGroup = { title: string; items: CatalogItem[] }

/**
 * Grouped by the job each component does, in the order data travels. Inside a group: first the generic ones,
 * then Databricks' products, then those of others.
 */
export const CATALOG: CatalogGroup[] = [
  {
    title: 'Sources',
    items: [
      { kind: 'source', label: 'Source' },
      { kind: 'source', label: 'App database', sub: 'PostgreSQL', icon: 'database', keywords: 'postgres mysql oltp' },
      { kind: 'source', label: 'REST API', sub: 'Third party', icon: 'globe', keywords: 'saas http' },
      { kind: 'source', label: 'App events', sub: 'Clickstream', icon: 'click', keywords: 'web mobile' },
      { kind: 'source', label: 'IoT devices', sub: 'Telemetry', icon: 'chip', keywords: 'sensor' },
      { kind: 'source', label: 'File drop', sub: 'CSV · JSON', icon: 'file', keywords: 'sftp csv' },
    ],
  },
  {
    title: 'Ingest',
    items: [
      { kind: 'transform', label: 'Batch ingest', icon: 'timer', keywords: 'load copy extract scheduled' },
      { kind: 'transform', label: 'Stream ingest', icon: 'radio', keywords: 'real time events' },
      { kind: 'transform', label: 'CDC connector', icon: 'branch', keywords: 'debezium change data capture' },
      { kind: 'queue', label: 'Queue', keywords: 'message broker topic buffer' },
      { kind: 'transform', label: 'Lakeflow Connect', icon: 'plug', keywords: 'ingest connector', databricks: true },
      { kind: 'transform', label: 'Auto Loader', icon: 'cloudUpload', keywords: 'ingest files cloudfiles', databricks: true },
      { kind: 'transform', label: 'Zerobus Ingest', icon: 'tableIn', keywords: 'streaming ingest', databricks: true },
      { kind: 'queue', label: 'Kafka topic', icon: 'mail', keywords: 'event hubs kinesis pubsub stream' },
    ],
  },
  {
    title: 'Transform',
    items: [
      { kind: 'transform', label: 'Transform' },
      { kind: 'transform', label: 'Clean', icon: 'brush', keywords: 'deduplicate dedup cast standardise' },
      { kind: 'transform', label: 'Join', icon: 'join', keywords: 'enrich merge combine lookup' },
      { kind: 'transform', label: 'Aggregate', icon: 'function', keywords: 'group by sum window metrics' },
      { kind: 'transform', label: 'Stream processing', icon: 'radio', keywords: 'real time stateful window flink' },
      { kind: 'transform', label: 'Declarative Pipeline', icon: 'workflow', keywords: 'lakeflow sdp dlt delta live tables', databricks: true },
      { kind: 'transform', label: 'Structured Streaming', icon: 'radio', keywords: 'spark', databricks: true },
      { kind: 'transform', label: 'Spark job', icon: 'zap', keywords: 'batch' },
      { kind: 'transform', label: 'dbt models', icon: 'layers', keywords: 'sql' },
    ],
  },
  {
    title: 'Storage',
    items: [
      { kind: 'storage', label: 'Storage', keywords: 'table' },
      { kind: 'storage', label: 'Object storage', sub: 'S3 · ADLS · GCS', icon: 'cloud', keywords: 'lake bucket blob' },
      { kind: 'storage', label: 'Open table format', sub: 'Lakehouse table', icon: 'layers', keywords: 'otf delta iceberg hudi paimon acid lakehouse' },
      { kind: 'storage', label: 'Data warehouse', sub: 'Warehouse', icon: 'gauge', keywords: 'snowflake bigquery redshift' },
      { kind: 'storage', label: 'Archive', sub: 'Cold storage', icon: 'history', keywords: 'glacier retention old backup' },
      { kind: 'storage', label: 'Bronze table', sub: 'Bronze · raw', icon: 'table', keywords: 'delta table medallion', databricks: true },
      { kind: 'storage', label: 'Silver table', sub: 'Silver · cleaned', icon: 'table', keywords: 'delta table medallion', databricks: true },
      { kind: 'storage', label: 'Gold table', sub: 'Gold · business', icon: 'table', keywords: 'delta table medallion', databricks: true },
      { kind: 'storage', label: 'Volume', sub: 'Files', icon: 'drive', keywords: 'unity files', databricks: true },
      { kind: 'storage', label: 'Delta table', sub: 'Delta Lake', icon: 'delta', keywords: 'open table format otf acid uniform lakehouse' },
      { kind: 'storage', label: 'Iceberg table', sub: 'Apache Iceberg', icon: 'iceberg', keywords: 'open table format otf acid lakehouse' },
      { kind: 'storage', label: 'Hudi table', sub: 'Apache Hudi', icon: 'tableIn', keywords: 'open table format otf acid upsert lakehouse' },
      { kind: 'storage', label: 'Parquet files', sub: 'Columnar files', icon: 'file', keywords: 'file format orc avro' },
    ],
  },
  {
    title: 'Serving',
    items: [
      { kind: 'consumer', label: 'Query engine', icon: 'gauge', keywords: 'sql trino presto athena' },
      { kind: 'consumer', label: 'Data API', icon: 'code', keywords: 'rest graphql endpoint serving' },
      { kind: 'consumer', label: 'Model endpoint', icon: 'bot', keywords: 'ml inference prediction serving' },
      { kind: 'storage', label: 'Serving database', sub: 'Low latency', icon: 'database', keywords: 'operational oltp postgres dynamodb' },
      { kind: 'storage', label: 'Vector index', sub: 'Embeddings', icon: 'search', keywords: 'rag search similarity' },
      { kind: 'storage', label: 'Cache', sub: 'Redis', icon: 'speed', keywords: 'key value' },
      { kind: 'consumer', label: 'SQL Warehouse', icon: 'gauge', keywords: 'dbsql serverless', databricks: true },
      { kind: 'consumer', label: 'Model Serving', icon: 'bot', keywords: 'ml endpoint', databricks: true },
      { kind: 'storage', label: 'Lakebase', sub: 'Managed Postgres', icon: 'lakebase', keywords: 'oltp', databricks: true },
      { kind: 'storage', label: 'AI Search index', sub: 'Vector index', icon: 'search', keywords: 'vector rag embeddings', databricks: true },
    ],
  },
  {
    title: 'Consumers',
    items: [
      { kind: 'consumer', label: 'Consumer', keywords: 'user analyst team' },
      { kind: 'consumer', label: 'Dashboard', icon: 'chart', keywords: 'report bi' },
      { kind: 'consumer', label: 'BI tool', icon: 'bars', keywords: 'tableau power bi looker' },
      { kind: 'consumer', label: 'Web app', icon: 'monitor', keywords: 'product api' },
      { kind: 'consumer', label: 'ML training', icon: 'beaker', keywords: 'model features' },
      { kind: 'consumer', label: 'Downstream system', icon: 'send', keywords: 'export partner share activation' },
      { kind: 'consumer', label: 'AI/BI Dashboard', icon: 'chart', keywords: 'bi', databricks: true },
      { kind: 'consumer', label: 'Genie', icon: 'sparkles', keywords: 'ai natural language', databricks: true },
    ],
  },
  {
    title: 'Governance & ops',
    items: [
      { kind: 'quality', label: 'Quality', keywords: 'checks tests validation' },
      { kind: 'transform', label: 'Orchestrator', icon: 'calendar', keywords: 'workflow schedule scheduler' },
      { kind: 'quality', label: 'Monitoring', icon: 'line', keywords: 'alerts observability metrics logs' },
      { kind: 'quality', label: 'Access control', icon: 'key', keywords: 'permissions security pii masking' },
      { kind: 'quality', label: 'Data catalog', icon: 'lock', keywords: 'governance lineage discovery metadata' },
      { kind: 'queue', label: 'Dead-letter queue', icon: 'inbox', keywords: 'dlq error' },
      { kind: 'quality', label: 'Unity Catalog', icon: 'lock', keywords: 'governance access lineage', databricks: true },
      { kind: 'quality', label: 'Expectations', icon: 'shield', keywords: 'quality checks', databricks: true },
      { kind: 'transform', label: 'Lakeflow Job', icon: 'calendar', keywords: 'workflow orchestration schedule', databricks: true },
      { kind: 'transform', label: 'Airflow DAG', icon: 'dag', keywords: 'orchestration' },
    ],
  },
  {
    title: 'Canvas',
    items: [
      { kind: 'zone', label: 'Zone', keywords: 'group area' },
      { kind: 'note', label: 'Note', keywords: 'text comment' },
      { kind: 'box', label: 'Box', keywords: 'shape rectangle generic' },
    ],
  },
]

/** The basic components: the menu on the board, and the keys 1 to 6 in this order. */
export const PIPELINE: CatalogItem[] = [
  { kind: 'source', label: 'Source' },
  { kind: 'transform', label: 'Transform' },
  { kind: 'storage', label: 'Storage' },
  { kind: 'quality', label: 'Quality' },
  { kind: 'consumer', label: 'Consumer' },
  { kind: 'queue', label: 'Queue' },
]

const ALL_ITEMS = CATALOG.flatMap((g) => g.items)

const offers = new Map<CatalogItem, CatalogItem>()
/**
 * A component of the catalogue as it is offered in the language of the app: that is the name it gets on the board.
 * In English it is the very same one.
 */
export function offered(item: CatalogItem): CatalogItem {
  if (language() === 'en') return item
  let local = offers.get(item)
  if (!local) {
    // Still found by what it is called in English.
    local = { ...item, label: t(item.label), ...(item.sub ? { sub: t(item.sub) } : {}), keywords: `${item.keywords ?? ''} ${item.label} ${item.sub ?? ''}`.trim() }
    offers.set(item, local)
  }
  return local
}

/** The catalogue in the language of the app. The titles of its groups are translated where they are shown. */
export const catalog = (): CatalogGroup[] => (language() === 'en' ? CATALOG : CATALOG.map((g) => ({ ...g, items: g.items.map(offered) })))

/** Without capitals or accents, which nobody types in a search. */
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export function searchCatalog(query: string): CatalogItem[] {
  const items = ALL_ITEMS.map(offered)
  const words = plain(query).split(/\s+/).filter(Boolean)
  if (!words.length) return items
  const hits = items.filter((i) => {
    const hay = plain(`${i.label} ${i.sub ?? ''} ${i.kind} ${t(KIND_NAMES[i.kind])} ${i.keywords ?? ''} ${i.databricks ? 'databricks' : ''}`)
    return words.every((w) => hay.includes(w))
  })
  const q = words.join(' ')
  const score = (i: CatalogItem) => {
    if ([i.label, i.sub ?? ''].some((text) => plain(text).startsWith(q))) return 0
    if (plain(i.label).includes(q)) return 1
    return i.keywords?.startsWith(q) ? 2 : 3
  }
  return hits.sort((a, b) => score(a) - score(b))
}

export const DEFAULT_SIZE: Record<Shape, { width: number; height: number }> = {
  wide: { width: 190, height: 56 },
  tile: { width: 120, height: 92 },
  box: { width: 160, height: 72 },
  note: { width: 220, height: 120 },
  zone: { width: 380, height: 260 },
}

/** Cards have a colour of their own to go back to; boxes, notes and zones just have the one picked. */
export const hasAutoColour = ({ kind }: { kind: Kind }) => !isResizable(SHAPE[kind])
export const pickedColour = (data: NodeData) => (hasAutoColour(data) ? data.colour : data.tint)

const asLayer = (tint: Tint | ''): Layer | null => LAYERS.find((l) => l === tint) ?? null

/** The classes that colour an item on the board, which can be drawn with less colour than was picked. */
export function drawnColour(data: NodeData, colours: Look['colours']) {
  const free = !hasAutoColour(data)
  if (colours === 'kind') return free ? `tint-${data.tint}` : colourOf(data)
  const picked = colours === 'layers' ? asLayer(pickedColour(data)) : null
  if (free) return `tint-${picked ?? 'grey'}`
  const named = colours === 'layers' ? layerOf(data) : null
  return ['kind-plain', picked ? `tint-${picked}` : named && `layer-${named}`].filter(Boolean).join(' ')
}

/** The names the legend gives to the colours of the kinds. */
export const KEY_KINDS: [Kind, string][] = [
  ['source', 'Source'], ['queue', 'Queue'], ['transform', 'Ingest & transform'], ['storage', 'Storage'],
  ['consumer', 'Serving & consumers'], ['quality', 'Quality & governance'],
]

/** What the legend explains: only the arrows and the colours that are on the board. Colours picked by hand mean whatever their author wants. */
export function legendOf(nodes: BoardNode[], edges: BoardEdge[], colours: Look['colours']) {
  const flows = (['batch', 'stream', 'control'] as const).filter((m) => edges.some((e) => (e.data?.mode ?? 'batch') === m))
  const kinds = new Set<Kind>()
  const layers = new Set<Layer>()
  for (const { data } of nodes) {
    if (colours === 'grey') break
    const layer = /(?:tint|layer)-(bronze|silver|gold)/.exec(drawnColour(data, colours))?.[1] as Layer | undefined
    if (layer && (colours === 'layers' || data.kind === 'storage')) layers.add(layer)
    else if (colours === 'kind' && hasAutoColour(data) && !data.colour) kinds.add(data.kind)
  }
  return {
    flows,
    colours: [
      ...KEY_KINDS.filter(([k]) => kinds.has(k)).map(([k, label]) => ({ label, className: `kind-${k}` })),
      ...LAYERS.filter((l) => layers.has(l)).map((l) => ({ label: l[0]!.toUpperCase() + l.slice(1), className: `layer-${l}` })),
    ],
  }
}

/** Shapes whose size belongs to the user instead of to their content. */
export const isResizable = (shape: Shape) => shape === 'box' || shape === 'note' || shape === 'zone'

/** Not `randomUUID`: browsers only offer that one over https or on localhost. */
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')

const DEFAULT_TEXT: Partial<Record<Kind, Partial<NodeData>>> = {
  zone: { sub: 'Zone', tint: 'grey' },
  note: { tint: 'amber' },
  box: { tint: 'grey' },
}

export function createNode(item: CatalogItem, position: { x: number; y: number }): BoardNode {
  const shape = SHAPE[item.kind]
  const isText = item.kind === 'zone' || item.kind === 'note'
  return {
    id: uid(),
    type: shape,
    position,
    ...(isResizable(shape) ? DEFAULT_SIZE[shape] : {}),
    data: {
      kind: item.kind,
      label: isText ? '' : item.label,
      sub: item.sub ?? '',
      icon: item.icon ?? '',
      text: '',
      columns: '',
      colour: '',
      aspects: {},
      ...DEFAULT_TEXT[item.kind],
      ...(item.kind === 'zone' ? { sub: t('Zone') } : {}),
      tint: item.tint ?? DEFAULT_TEXT[item.kind]?.tint ?? 'blue',
    },
  }
}

export type Column = { name: string; type: string; key: '' | 'PK' | 'FK' }

export function parseColumns(src: string): Column[] {
  return src
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', ...rest] = line.replace(/,$/, '').split(/\s+/)
      const last = rest.at(-1)?.toUpperCase()
      const key = last === 'PK' || last === 'FK' ? last : ''
      return { name, type: (key ? rest.slice(0, -1) : rest).join(' '), key }
    })
}

export type Rect = { x: number; y: number; width: number; height: number }

export function rectOf(n: BoardNode): Rect {
  const d = DEFAULT_SIZE[n.type ?? 'box']
  return {
    x: n.position.x,
    y: n.position.y,
    width: n.width ?? n.measured?.width ?? d.width,
    height: n.height ?? n.measured?.height ?? d.height,
  }
}

const area = (n: BoardNode) => {
  const r = rectOf(n)
  return r.width * r.height
}

export function centreInside(inner: BoardNode, outer: BoardNode) {
  const i = rectOf(inner)
  const o = rectOf(outer)
  const cx = i.x + i.width / 2
  const cy = i.y + i.height / 2
  return cx >= o.x && cx <= o.x + o.width && cy >= o.y && cy <= o.y + o.height
}

const wholeInside = (inner: BoardNode, outer: BoardNode) => {
  const i = rectOf(inner)
  const o = rectOf(outer)
  return i.x >= o.x && i.y >= o.y && i.x + i.width <= o.x + o.width && i.y + i.height <= o.y + o.height
}

/**
 * The one zone each node belongs to: the smallest that holds its centre. A zone belongs to
 * another only when it is completely inside, so zones that merely overlap stay independent.
 */
export function parentZones(nodes: BoardNode[]): Map<string, string> {
  const parents = new Map<string, string>()
  const zones = nodes.filter((n) => n.type === 'zone').sort((a, b) => area(b) - area(a))
  for (const z of zones)
    for (const n of nodes) {
      if (n.id === z.id) continue
      if (n.type === 'zone' ? area(n) < area(z) && wholeInside(n, z) : centreInside(n, z)) parents.set(n.id, z.id)
    }
  return parents
}

/** Everything in a zone, including what is in the zones inside it. */
export function contentOf(zoneIds: Iterable<string>, nodes: BoardNode[]): Map<string, string> {
  const roots = new Set(zoneIds)
  const parents = parentZones(nodes)
  const content = new Map<string, string>()
  for (const n of nodes) {
    let up = parents.get(n.id)
    while (up !== undefined && !roots.has(up)) up = parents.get(up)
    if (up !== undefined) content.set(n.id, up)
  }
  return content
}

/**
 * Drawing order of the zones, all of them behind the rest. Smaller ones go above bigger ones so a
 * nested zone can be clicked; a selected zone comes to the front, with the zones inside it, so that
 * its corners can be grabbed even where another zone overlaps it.
 */
export function stackZones(nodes: BoardNode[]): BoardNode[] {
  let order = nodes.filter((n) => n.type === 'zone').sort((a, b) => area(b) - area(a))
  for (const top of order.filter((z) => z.selected)) {
    const raised = new Set(order.filter((z) => z === top || (area(z) < area(top) && wholeInside(z, top))))
    order = [...order.filter((z) => !raised.has(z)), ...raised]
  }
  const level = new Map(order.map((n, i) => [n.id, -1000 + i]))
  return nodes.map((n) => (n.type === 'zone' ? { ...n, zIndex: level.get(n.id)! } : n))
}

const SIDES = ['left', 'right', 'top', 'bottom'] as const
/**
 * The side of a component an arrow leaves from, and the one it arrives at. Drawn by hand, it leaves from the
 * right and arrives at the left, or uses the top and the bottom; turned around, it can be the other way.
 */
export const leaves = (side: unknown) => oneOf(side, SIDES, 'right')
export const arrives = (side: unknown) => oneOf(side, SIDES, 'left')
/** Where an arrow arrives when only the component was pointed at: the side that faces the one it left from. */
export const facing = (side: unknown) => (side === 'top' ? 'bottom' : side === 'bottom' ? 'top' : 'left')

export type Ends = { source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null }

export const endsOf = ({ source, target, sourceHandle, targetHandle }: Ends) => ({
  source,
  target,
  sourceHandle: leaves(sourceHandle),
  targetHandle: arrives(targetHandle),
})

/** The same arrow pointing the other way, over the same line. */
export const turned = <E extends Ends>(e: E) => ({
  ...e,
  ...endsOf({ source: e.target, target: e.source, sourceHandle: arrives(e.targetHandle), targetHandle: leaves(e.sourceHandle) }),
})

/** There is one arrow per direction between two components, so one of a pair cannot turn around. */
export const canTurn = (e: Ends, edges: Ends[]) => !edges.some((o) => o.source === e.target && o.target === e.source)

export const newEdge = (ends: Ends, line: EdgeLine = 'elbow'): BoardEdge => ({
  id: uid(),
  type: 'flow',
  ...endsOf(ends),
  data: { label: '', mode: 'batch', line, aspects: {} },
})

export const hasAspect = (v: AspectValue | undefined) => !!v && (v.picks.length > 0 || v.note.trim() !== '')

export function aspectSummary(v: AspectValue | undefined): string {
  if (!v) return ''
  // The options are kept in English in the file, so a board reads the same in every language; the note is in the author's words.
  return [...v.picks.map((p) => t(p)), v.note.trim()].filter(Boolean).join(', ')
}

/* ---------- reading boards from disk ---------- */

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const obj = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const oneOf = <T extends string>(v: unknown, all: readonly T[], fallback: T): T =>
  all.includes(v as T) ? (v as T) : fallback

/** An ending may be left empty, but not long or with line breaks: it is a piece of a name. */
function cleanNaming(v: unknown): Naming {
  const src = obj(v)
  const usual = usualNaming()
  return Object.fromEntries(LAYERS.map((l) => [l, typeof src[l] === 'string' ? src[l].replace(/\s+/g, '').slice(0, 24) : usual[l]])) as Naming
}

/** Only the decisions there are, each with something in it. */
export function cleanAspects(v: unknown): Aspects {
  const src = obj(v)
  const out: Aspects = {}
  for (const { id } of ASPECTS) {
    if (!Object.hasOwn(src, id)) continue
    const a = obj(src[id])
    const picks = Array.isArray(a.picks) ? a.picks.filter((p): p is string => typeof p === 'string') : []
    const value = { picks, note: str(a.note) }
    if (hasAspect(value)) out[id] = value
  }
  return out
}

export const emptyPractice = (): Practice => ({ prompt: '', notes: '', minutes: 45, volume: emptyVolume() })

export function emptyBoard(name = t('Untitled board')): Board {
  return {
    version: 1,
    id: uid(),
    name,
    updatedAt: Date.now(),
    nodes: [],
    edges: [],
    aspects: {},
    stages: [],
    look: usualLook(),
    practice: emptyPractice(),
    naming: usualNaming(),
  }
}

function cleanLook(raw: unknown): Look {
  const l = obj(raw)
  const usual = usualLook()
  const flag = (key: Exclude<keyof Look, 'colours'>) => (typeof l[key] === 'boolean' ? l[key] : usual[key])
  return {
    decisions: flag('decisions'),
    columns: flag('columns'),
    details: flag('details'),
    colours: oneOf(l.colours, ['kind', 'layers', 'grey'] as const, usual.colours),
    legend: flag('legend'),
    dots: flag('dots'),
    snap: flag('snap'),
    guides: flag('guides'),
    around: flag('around'),
  }
}

function cleanVolume(raw: unknown): Volume {
  const v = obj(raw)
  const usual = emptyVolume()
  return {
    count: str(v.count),
    per: oneOf(v.per, Object.keys(PERIODS) as Volume['per'][], usual.per),
    size: str(v.size),
    unit: oneOf(v.unit, Object.keys(SIZES) as Volume['unit'][], usual.unit),
    peak: str(v.peak),
  }
}

function cleanStages(raw: unknown): Stage[] {
  const ids = new Set<string>()
  const stages: Stage[] = []
  for (const item of Array.isArray(raw) ? raw : []) {
    const s = obj(item)
    const c = obj(s.content)
    const whole = Array.isArray(c.nodes) && Array.isArray(c.edges)
    // Damaged, not open: taking it for the open one would lose both.
    if (!whole && s.content != null) throw new Error(t('This file is not a Pizarra board.'))
    const content = whole ? parseContent(c.nodes as unknown[], c.edges as unknown[]) : null
    // Two without content would both claim to be the open one.
    if (!content && stages.some((o) => !o.content)) continue
    const id = str(s.id) && !ids.has(str(s.id)) ? str(s.id) : uid()
    ids.add(id)
    stages.push({ id, name: str(s.name) || t('Stage {n}', { n: stages.length + 1 }), content })
  }
  if (stages.length && stages.every((s) => s.content)) stages.unshift({ id: uid(), name: t('Open stage'), content: null })
  return stages.length > 1 ? stages : []
}

/** Turns anything into a valid board, or throws when it plainly is not one. */
export function parseBoard(raw: unknown): Board {
  const b = obj(raw)
  if (!Array.isArray(b.nodes) || !Array.isArray(b.edges)) throw new Error(t('This file is not a Pizarra board.'))
  const content = parseContent(b.nodes, b.edges)
  if (b.nodes.length && !content.nodes.length) throw new Error(t('This file is not a Pizarra board.'))
  const p = obj(b.practice)
  return {
    version: 1,
    id: str(b.id) || uid(),
    name: str(b.name) || t('Untitled board'),
    updatedAt: num(b.updatedAt, Date.now()),
    ...content,
    aspects: cleanAspects(b.aspects),
    stages: cleanStages(b.stages),
    look: cleanLook(b.look),
    practice: {
      prompt: str(p.prompt),
      notes: str(p.notes),
      minutes: Math.min(240, Math.max(1, num(p.minutes, 45))),
      volume: cleanVolume(p.volume),
    },
    naming: cleanNaming(b.naming),
  }
}

/** The canvas looks elements up by id in a CSS selector without escaping it, so what would break one is written as %xx. */
const idOf = (v: unknown) =>
  (typeof v === 'number' && Number.isFinite(v) ? String(v) : str(v)).replace(/["\\\n\r\f]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)

/** Far beyond any real board, and near enough for the arrows to be worked out. */
const FAR = 1e6
const coord = (v: unknown) => Math.max(-FAR, Math.min(FAR, num(v, 0)))
const length = (v: unknown, least: number, usual: number) => Math.max(least, Math.min(FAR / 10, num(v, usual)))

function parseContent(rawNodes: unknown[], rawEdges: unknown[]): Content {
  const ids = new Set<string>()
  const nodes: BoardNode[] = []
  for (const item of rawNodes) {
    const n = obj(item)
    const d = obj(n.data)
    const id = idOf(n.id)
    if (!id || ids.has(id)) continue
    ids.add(id)
    const kind = oneOf(d.kind, KINDS, 'box')
    const shape = canReshape({ kind }) ? oneOf(n.type as Shape, CARD_SHAPES as Shape[], SHAPE[kind]) : SHAPE[kind]
    const size = DEFAULT_SIZE[shape]
    const pos = obj(n.position)
    nodes.push({
      id,
      type: shape,
      position: { x: coord(pos.x), y: coord(pos.y) },
      ...(isResizable(shape)
        ? { width: length(n.width, 40, size.width), height: length(n.height, 30, size.height) }
        : {}),
      data: {
        kind,
        label: str(d.label),
        sub: str(d.sub),
        icon: str(d.icon),
        text: str(d.text),
        columns: str(d.columns),
        tint: oneOf(d.tint, TINTS, 'blue'),
        colour: oneOf(d.colour, ['', ...TINTS], ''),
        aspects: cleanAspects(d.aspects),
      },
    })
  }
  const linkable = new Set(nodes.filter((n) => n.type !== 'zone').map((n) => n.id))
  const edgeIds = new Set<string>()
  const pairs = new Set<string>()
  const edges: BoardEdge[] = []
  for (const item of rawEdges) {
    const e = obj(item)
    const d = obj(e.data)
    const source = idOf(e.source)
    const target = idOf(e.target)
    const pair = JSON.stringify([source, target])
    if (source === target || !linkable.has(source) || !linkable.has(target) || pairs.has(pair)) continue
    pairs.add(pair)
    const wanted = idOf(e.id)
    // Nodes and arrows are looked up by id alike, so they cannot share one.
    const id = wanted && !edgeIds.has(wanted) && !ids.has(wanted) ? wanted : uid()
    edgeIds.add(id)
    edges.push({
      id,
      type: 'flow',
      ...endsOf({ source, target, sourceHandle: str(e.sourceHandle), targetHandle: str(e.targetHandle) }),
      data: {
        label: str(d.label),
        mode: oneOf(d.mode, ['batch', 'stream', 'control'] as const, 'batch'),
        line: oneOf(d.line, ['elbow', 'curved'] as const, 'elbow'),
        aspects: cleanAspects(d.aspects),
      },
    })
  }
  return { nodes, edges }
}
