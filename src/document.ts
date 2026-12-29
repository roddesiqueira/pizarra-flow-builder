import { t } from './i18n'
import { type Aspects, ASPECTS, aspectSummary, type Board, type BoardEdge, type BoardNode, type FlowMode, hasAspect, type Kind, parentZones, parseColumns } from './model'
import { type Check, type CheckGroup, reviewBoard } from './review'
import { volumeOf } from './volume'
import { zonesInOrder } from './walk'

export const KIND_NAMES: Record<Kind, string> = {
  source: 'Source', transform: 'Transform', storage: 'Storage', quality: 'Quality', consumer: 'Consumer', queue: 'Queue',
  box: 'Box', note: 'Note', zone: 'Zone',
}
export const FLOW_NAMES: Record<FlowMode, string> = { batch: 'Batch', stream: 'Streaming', control: 'Control' }
export const CHECK_GROUPS: { id: CheckGroup; title: string; hint?: string }[] = [
  { id: 'shape', title: 'Shape of the design' },
  { id: 'each', title: 'Decisions, piece by piece', hint: 'On the piece, on its arrows, or on a zone around it.' },
  { id: 'once', title: 'At least once', hint: 'On any piece, arrow or zone.' },
  { id: 'extra', title: 'Bring up if it fits', hint: 'Not every case needs them.' },
]

/** One line of text, safe inside a paragraph, a heading or a list. */
const line = (text: string) => text.trim().replace(/\s*\n\s*/g, ' ').replace(/([\\`*[\]<>#|])/g, '\\$1')
/** The same for a cell of a table. */
const cell = (text: string) => line(text) || '–'
/** Text of several lines, each one kept, under a list item. */
const block = (text: string, indent: string) =>
  text.trim().split('\n').map((l) => `${indent}${l.trim() ? line(l) : ''}`.trimEnd()).join('  \n')

const nameOf = (n: BoardNode | undefined) => (n?.data.label.trim() || n?.data.sub.trim() || t('Unnamed')).replace(/\s*\n\s*/g, ' ')

const decisions = (aspects: Aspects) =>
  ASPECTS.filter((a) => hasAspect(aspects[a.id])).map((a) => ({ label: t(a.label), value: aspectSummary(aspects[a.id]) }))

/**
 * The design written down: what there is, what was decided on each piece and what the checklist still misses.
 * It is what is drawn on the open stage, in the order it is read on the board.
 */
export function boardMarkdown(board: Board): string {
  const { nodes, edges, practice } = board
  const out: string[] = [`# ${line(board.name) || t('Untitled board')}`]
  const add = (...lines: string[]) => out.push(...lines)
  const open = board.stages.find((s) => !s.content)
  if (open) add('', `_${t('Stage')}: ${line(open.name)}_`)

  if (practice.prompt.trim()) add('', `## ${t('Prompt')}`, '', ...practice.prompt.trim().split('\n').map((l) => `> ${line(l)}`.trimEnd()))
  if (practice.notes.trim()) add('', `## ${t('Notes')}`, '', block(practice.notes, ''))

  const volume = volumeOf(practice.volume)
  if (volume) {
    const rows: [string, string, string?][] = [
      [t('Events'), volume.events, volume.peak?.events],
      [t('Throughput'), volume.speed, volume.peak?.speed],
      [t('Per day'), volume.day],
      [t('Per year'), volume.year],
    ]
    add('', `## ${t('Volume')}`, '', `| | ${t('Average')} |${volume.peak ? ` ${t('Peak')} |` : ''}`, `| --- | --- |${volume.peak ? ' --- |' : ''}`)
    for (const [label, average, peak] of rows) add(`| ${label} | ${average} |${volume.peak ? ` ${peak ?? '–'} |` : ''}`)
    add('', t('Raw data, before it is compressed.'))
  }

  const whole = decisions(board.aspects)
  if (whole.length) add('', `## ${t('Decisions for the whole design')}`, '', ...whole.map((d) => `- **${d.label}:** ${line(d.value)}`))

  // Components, zone by zone.
  const parents = parentZones(nodes)
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const parts = nodes.filter((n) => n.type !== 'zone' && n.type !== 'note')
  const inOrder = (list: BoardNode[]) => [...list].sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y)
  const component = (n: BoardNode) => {
    const { data } = n
    const what = [t(KIND_NAMES[data.kind]), data.sub.trim()].filter(Boolean).map(line).join(' · ')
    const lines = [`- **${line(nameOf(n))}** (${what})`]
    if (data.text.trim()) lines.push(block(data.text, '  '))
    const columns = parseColumns(data.columns)
    if (columns.length) lines.push(`  - ${t('Columns')}: ${columns.map((c) => `\`${[c.name, c.type, c.key].filter(Boolean).join(' ').replaceAll('`', "'")}\``).join(', ')}`)
    for (const d of decisions(data.aspects)) lines.push(`  - ${d.label}: ${line(d.value)}`)
    return lines
  }
  const zones = zonesInOrder(nodes)
  if (parts.length) {
    add('', `## ${t('Components')}`)
    const path = (z: BoardNode): string => {
      const up = byId.get(parents.get(z.id) ?? '')
      return (up ? `${path(up)} › ` : '') + line(nameOf(z))
    }
    for (const z of zones) {
      const mine = inOrder(parts.filter((n) => parents.get(n.id) === z.id))
      const own = decisions(z.data.aspects)
      if (!mine.length && !own.length && !z.data.text.trim()) continue
      const tag = z.data.label.trim() && z.data.sub.trim() ? ` (${line(z.data.sub)})` : ''
      add('', `### ${path(z)}${tag}`)
      if (z.data.text.trim()) add('', block(z.data.text, ''))
      if (own.length) add('', `${t('For everything inside this zone:')} ${own.map((d) => `**${d.label}:** ${line(d.value)}`).join('; ')}`)
      if (mine.length) add('', ...mine.flatMap(component))
    }
    const loose = inOrder(parts.filter((n) => !parents.has(n.id)))
    if (loose.length) {
      if (zones.length) add('', `### ${t('Outside the zones')}`)
      add('', ...loose.flatMap(component))
    }
  }

  const flows = edges.filter((e) => byId.has(e.source) && byId.has(e.target))
  const arrow = (e: BoardEdge) => `${nameOf(byId.get(e.source))} → ${nameOf(byId.get(e.target))}`
  if (flows.length) {
    add('', `## ${t('Flows')}`, '', `| ${t('From')} | ${t('To')} | ${t('Type of flow')} | ${t('Label')} | ${t('Decisions')} |`, '| --- | --- | --- | --- | --- |')
    const order = new Map(inOrder(nodes).map((n, i) => [n.id, i]))
    for (const e of [...flows].sort((a, b) => order.get(a.source)! - order.get(b.source)! || order.get(a.target)! - order.get(b.target)!)) {
      const decided = decisions(e.data?.aspects ?? {}).map((d) => `${d.label}: ${d.value}`).join('; ')
      add(`| ${cell(nameOf(byId.get(e.source)))} | ${cell(nameOf(byId.get(e.target)))} | ${t(FLOW_NAMES[e.data?.mode ?? 'batch'])} | ${cell(e.data?.label ?? '')} | ${cell(decided)} |`)
    }
  }

  const written = inOrder(nodes.filter((n) => n.type === 'note' && n.data.label.trim()))
  if (written.length) add('', `## ${t('Notes on the board')}`, '', ...written.map((n) => `- ${block(n.data.label, '  ').trimStart()}`))

  if (nodes.length) {
    const checks = reviewBoard(nodes, edges, board.aspects)
    /** What a check that fails points at. */
    const where = (c: Check) => {
      if (c.ok) return ''
      const names = [...(c.nodeIds ?? []).map((id) => nameOf(byId.get(id))), ...(c.edgeIds ?? []).flatMap((id) => edges.filter((e) => e.id === id).map(arrow))]
      return names.length ? ` (${c.aspect ? `${t('missing')}: ` : ''}${names.map(line).join(', ')})` : ''
    }
    add('', `## ${t('Checklist')}`)
    for (const g of CHECK_GROUPS) {
      const items = checks.filter((c) => c.group === g.id)
      if (!items.length) continue
      add('', `### ${t(g.title)}`, '', ...items.map((c) => `- [${c.ok ? 'x' : ' '}] ${c.text}${c.count ? ` – ${c.count}` : ''}${where(c)}`))
    }
    add('', `_${t('This only checks what is on the board, not whether the design is right.')}_`)
  }

  const others = board.stages.filter((s) => s.content)
  if (open && others.length) add('', '---', '', `${t('Other stages of this board:')} ${others.map((s) => line(s.name)).join(', ')}.`)
  return `${out.join('\n')}\n`
}
