import { RectangleHorizontal, RectangleVertical, Square, SquareDashed, StickyNote } from 'lucide-react'
import { DATABRICKS_ICONS } from './databricks-icons'
import type { AspectId, CardShape, Kind } from './model'

const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: '1', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

/** Databricks' icons, and two drawn here in the same style for what they have none for. */
const DRAWINGS = {
  ...DATABRICKS_ICONS,
  delta: [LINE, '<path d="M8 2.5L14 13.5H2Z"/><path d="M8 7L10.2 11H5.8Z"/>'],
  iceberg: [LINE, '<path d="M5 6.5L6.6 2.5L8.6 1.8L9.6 4.2L11 5L11.6 6.5"/><path d="M1 6.5H15"/><path d="M4 6.5L2.8 8.8L5.2 10.4L6 13L8.6 14.4L10.4 11.8L13 10.4L12.8 6.5"/><path d="M8.6 1.8L7.8 6.5"/>'],
} as const

type IconName = keyof typeof DRAWINGS

/** The names saved in boards. The ones up to `monitor` are older: they keep working, with a new drawing. */
export const NAMED: Record<string, IconName> = {
  plug: 'ingestion', cloudUpload: 'cloudUpload', zap: 'lightning', table: 'table', workflow: 'pipeline',
  calendar: 'workflows', radio: 'stream', shield: 'passFailChecklist', lock: 'catalog', database: 'database',
  drive: 'folderCloud', gauge: 'cloudDatabase', chart: 'dashboard', sparkles: 'genieOne', bot: 'cloudModel',
  search: 'tableVector', globe: 'globe', file: 'fileDocument', mail: 'mail', inbox: 'danger', branch: 'sync',
  layers: 'layer', monitor: 'app',
  tableIn: 'arrowInTable', lakebase: 'lakebase', click: 'cursorClick', chip: 'chip', dag: 'dag', cloud: 'cloud',
  speed: 'speedometer', bars: 'barChart', beaker: 'beaker',
  brush: 'brush', join: 'joinOperator', function: 'function', code: 'code', line: 'chartLine',
  users: 'userGroup', filter: 'filter', check: 'shieldCheck', key: 'lock', clock: 'clock', timer: 'calendarClock',
  tableClock: 'tableClock', history: 'history', send: 'send', refresh: 'refresh', bell: 'notification', trash: 'trash',
  delta: 'delta', iceberg: 'iceberg',
}

/** What the icon picker offers, with the words shown on hover. */
export const ICON_CHOICES: [name: string, label: string][] = [
  ['database', 'Database'], ['table', 'Table'], ['tableIn', 'Load into table'], ['tableClock', 'Table history'], ['delta', 'Delta'], ['iceberg', 'Iceberg'],
  ['lakebase', 'Lakebase'], ['drive', 'Files in the cloud'], ['cloud', 'Cloud'], ['cloudUpload', 'Cloud upload'],
  ['file', 'File'], ['layers', 'Layers'], ['mail', 'Queue'], ['radio', 'Stream'], ['plug', 'Ingestion'],
  ['zap', 'Spark job'], ['filter', 'Filter'], ['brush', 'Clean'], ['join', 'Join'], ['function', 'Function'], ['workflow', 'Pipeline'], ['dag', 'DAG'], ['branch', 'Sync'],
  ['refresh', 'Retry'], ['send', 'Send'], ['calendar', 'Workflow'], ['timer', 'Schedule'], ['clock', 'Clock'],
  ['history', 'History'], ['check', 'Quality check'], ['shield', 'Checklist'], ['lock', 'Catalog'], ['key', 'Lock'],
  ['bell', 'Alert'], ['inbox', 'Errors'], ['trash', 'Trash'], ['users', 'Users'], ['monitor', 'App'],
  ['globe', 'Web or API'], ['code', 'Code'], ['click', 'Clicks'], ['chip', 'Device'], ['chart', 'Dashboard'], ['bars', 'Bar chart'], ['line', 'Line chart'],
  ['gauge', 'Warehouse'], ['speed', 'Speed'], ['search', 'Search'], ['sparkles', 'Genie'], ['bot', 'Model'],
  ['beaker', 'Experiment'],
]

const BY_KIND = {
  source: 'database', transform: 'filter', storage: 'table', quality: 'shieldCheck', consumer: 'userGroup', queue: 'mail',
} satisfies Partial<Record<Kind, IconName>>

const PLAIN = { box: Square, note: StickyNote, zone: SquareDashed }

const BY_ASPECT: Record<AspectId, IconName> = {
  schedule: 'calendarClock', freshness: 'clock', delivery: 'send', load: 'arrowInTable', parallelism: 'chip',
  history: 'tableClock', retention: 'trash', late: 'history', errors: 'refresh', alerting: 'notification', quality: 'shieldCheck',
  access: 'lock', audit: 'fileDocument',
}

function Icon({ name, size, label }: { name: IconName; size: number; label?: string }) {
  const [style, body] = DRAWINGS[name]
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      {...style}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the drawings are the ones this file ships with, never text someone wrote
      dangerouslySetInnerHTML={{ __html: body }}
    />
  )
}

export function KindIcon({ kind, icon, size = 20 }: { kind: Kind; icon?: string; size?: number }) {
  if (icon && Object.hasOwn(NAMED, icon)) return <Icon name={NAMED[icon]!} size={size} />
  if (kind === 'box' || kind === 'note' || kind === 'zone') {
    const Plain = PLAIN[kind]
    return <Plain size={size} aria-hidden />
  }
  return <Icon name={BY_KIND[kind]} size={size} />
}

/** Marks the components that are Databricks products. */
/* The words of `ICON_CHOICES` are translated where they are shown. */
export const DatabricksMark = ({ size }: { size: number }) => <Icon name="databricks" size={size} label="Databricks" />

export const AspectIcon = ({ id, size, label }: { id: AspectId; size: number; label?: string }) => (
  <Icon name={BY_ASPECT[id]} size={size} label={label} />
)

const SHAPES = { wide: RectangleHorizontal, tile: RectangleVertical, box: Square }
export const ShapeIcon = ({ shape, size }: { shape: CardShape; size: number }) => {
  const Shape = SHAPES[shape]
  return <Shape size={size} aria-hidden />
}
