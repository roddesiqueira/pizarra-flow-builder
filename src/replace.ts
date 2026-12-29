import { createContext } from 'react'
import { ES } from './es'
import { tk } from './i18n'
import { type BoardNode, canReshape, CATALOG, type CatalogGroup, type CatalogItem, hasAutoColour, layerOf, type NodeData, offered } from './model'

/** Opens the list of what a component can be replaced with. */
export const ReplaceContext = createContext<(id: string) => void>(() => {})

const ITEMS = CATALOG.flatMap((g) => g.items)
/** By name: what is dropped is a copy of the one in the catalogue. */
const STORAGE = new Set(CATALOG.find((g) => g.title === 'Storage')!.items.map((i) => i.label))
const LABELS = new Set(ITEMS.map((i) => i.label))
/** The detail without the layer put before it when a table is replaced. */
const bare = (sub: string) => sub.trim().replace(/^(?:Bronze|Silver|Gold)(?: · |$)/, '')
/**
 * What a name or a detail of the catalogue says in English, in whichever language it was put on the board: the
 * catalogue is told apart from what was written by hand by its English words. Anything else comes back as it is.
 */
const BACK = new Map(ITEMS.flatMap((i) => [i.label, i.sub ?? '']).flatMap((text) => (ES[text] ? [[ES[text], text] as const] : [])))
const en = (text: string) => {
  const layer = /^(Bronze|Silver|Gold) · (.+)$/.exec(text)
  return BACK.get(text) ?? (layer && BACK.has(layer[2]!) ? `${layer[1]} · ${BACK.get(layer[2]!)}` : text)
}
const isNamed = ({ label }: NodeData) => !!label.trim() && !LABELS.has(en(label.trim()))
/** A detail that came with this component, instead of being written by hand. */
const isStock = ({ kind, label, sub, icon }: NodeData) => {
  // Only tables get a layer put before it.
  const own = en(kind === 'storage' ? bare(sub) : sub.trim())
  const is = (text?: string) => text === own || text === en(sub.trim())
  return !own || ITEMS.some((i) => i.kind === kind && (is(i.label) || ((i.label === en(label.trim()) || (i.icon && i.icon === icon)) && is(i.sub))))
}

/** The detail of a component replaced with another. A table stays in its layer, unless the new one is of another. */
function detailAs(data: NodeData, item: CatalogItem, label: string, as: string) {
  const stock = isStock(data)
  const detail = stock ? as : data.sub
  const own = layerOf(item)
  const layer = STORAGE.has(en(item.label)) ? (own ?? layerOf(data)) : null
  const inName = layerOf({ kind: 'storage', label })
  if (!layer || (inName && !own)) return detail
  const name = layer[0]!.toUpperCase() + layer.slice(1)
  const rest = stock || detail.startsWith(name) ? detail : bare(detail)
  return inName === layer || layerOf({ kind: 'storage', label: rest }) === layer ? rest : [name, rest].filter(Boolean).join(' · ')
}

/** Only components and boxes: notes and zones are something else. */
export const canReplace = canReshape

/**
 * What a component says once it is replaced with another. All that was written by hand stays. A name of its own stays
 * too, and then the detail tells what it is now.
 */
export function dataAs(data: NodeData, item: CatalogItem): NodeData {
  const named = isNamed(data)
  const label = named ? data.label : item.label
  const picked = hasAutoColour(data) ? data.colour : data.tint === 'grey' ? '' : data.tint
  return {
    ...data,
    kind: item.kind,
    label,
    sub: detailAs(data, item, label, named ? (item.icon ? item.label : '') : (item.sub ?? '')),
    icon: item.icon ?? '',
    // Boxes keep the colour picked for them somewhere else.
    ...(hasAutoColour(item) ? { colour: picked } : { colour: '' as const, tint: picked || ('grey' as const) }),
  }
}

/** Whether replacing it with this would change anything. */
export function differs(data: NodeData, item: CatalogItem) {
  if (!canReplace(data) || !canReplace(item)) return false
  // With a name of its own, its icon and detail tell what it already is.
  const same = ITEMS.filter((i) => i.kind === data.kind && (i.icon ?? '') === data.icon && [i.label, i.sub ?? ''].some((text) => text === en(data.sub.trim()) || text === en(bare(data.sub))))
  if (isNamed(data) && same.length === 1 && same[0]!.label === en(item.label)) return false
  const next = dataAs(data, item)
  // The same one in the other language is no change.
  return (['kind', 'label', 'sub', 'icon'] as const).some((k) => en(next[k]) !== en(data[k]))
}

/** The one of the catalogue a component is, as far as can be told once it has a name of its own. */
const itemOf = ({ kind, label, sub, icon }: NodeData) =>
  ITEMS.find((i) => i.kind === kind && i.label === en(label.trim())) ??
  ITEMS.find((i) => i.kind === kind && (i.label === en(bare(sub)) || (i.sub && i.sub === en(sub.trim())))) ??
  ITEMS.find((i) => i.kind === kind && (i.icon ?? '') === icon) ??
  ITEMS.find((i) => i.kind === kind)

/** What it can be replaced with: first the ones that do the same job. */
export function alternatives({ data }: BoardNode): CatalogGroup[] {
  const own = itemOf(data)
  const group = CATALOG.find((g) => own && g.items.includes(own))
  const of = (items: CatalogItem[]) => items.filter((i) => differs(data, i)).map(offered)
  return [
    { title: group?.title ?? '', items: of(group?.items ?? []) },
    { title: tk('Everything else'), items: of(CATALOG.filter((g) => g !== group).flatMap((g) => g.items)) },
  ].filter((g) => g.items.length)
}
