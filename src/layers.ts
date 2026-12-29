import { type BoardNode, CATALOG, CARD_SHAPES, createNode, type Layer, LAYERS, layerOf, type Naming, type NodeData, offered, rectOf } from './model'

const endsWith = (label: string, ending: string) => !!ending && label.trim().toLowerCase().endsWith(ending.toLowerCase())

/** The layer of a table: the one it says, or else the one the ending of its name stands for on this board. */
export function layerIn(data: Pick<NodeData, 'kind' | 'label' | 'sub'>, naming: Naming): Layer | null {
  if (data.kind !== 'storage') return null
  return layerOf(data) ?? LAYERS.find((l) => endsWith(data.label, naming[l])) ?? null
}

export const after = (layer: Layer | null): Layer | null => (layer === 'bronze' ? 'silver' : layer === 'silver' ? 'gold' : null)

/** `Bronze` gives `Silver`, `BRONZE` gives `SILVER`. */
const written = (as: string, word: Layer) =>
  as === as.toUpperCase() ? word.toUpperCase() : as[0] === as[0]!.toUpperCase() ? word[0]!.toUpperCase() + word.slice(1) : word

/**
 * What a table is called in another layer: `orders_raw` gives `orders_curated`, `bronze.orders` gives `silver.orders`,
 * and a name that says nothing about its layer gets the ending of the new one.
 */
export function nameIn(label: string, from: Layer, to: Layer, naming: Naming): string {
  const name = label.trim()
  if (!name) return ''
  if (endsWith(name, naming[from])) return name.slice(0, name.length - naming[from].length) + naming[to]
  const word = new RegExp(`(^|[^a-z])(${from})(?![a-z])`, 'i')
  if (word.test(name)) return name.replace(word, (_, before: string, said: string) => before + written(said, to))
  return name + naming[to]
}

/** Bronze, Silver and Gold are said the same in every language. */
export const layerName = (l: Layer) => l[0]!.toUpperCase() + l.slice(1)

const TABLES: Record<Layer, string> = { bronze: 'Bronze table', silver: 'Silver table', gold: 'Gold table' }
const GAP = 90

/**
 * The table that comes after this one, placed at its right: named after it, with its columns and drawn the same
 * way. Null for what is not a table of a layer, and for gold, which is the last one.
 */
export function nextTable(from: BoardNode, nodes: BoardNode[], naming: Naming): BoardNode | null {
  const layer = layerIn(from.data, naming)
  const to = after(layer)
  if (!layer || !to) return null
  const item = offered(CATALOG.flatMap((g) => g.items).find((i) => i.label === TABLES[to])!)
  const made = createNode(item, from.position)
  const box = rectOf(from)
  const position = { x: box.x + box.width + GAP, y: box.y }
  const taken = nodes.filter((n) => n.type !== 'zone').map(rectOf)
  const hits = () => taken.some((r) => position.x < r.x + r.width + 16 && position.x + box.width + 16 > r.x && position.y < r.y + r.height + 16 && position.y + box.height + 16 > r.y)
  while (hits()) position.y += box.height + 24
  const shape = (CARD_SHAPES as string[]).includes(from.type ?? '') ? from.type! : made.type!
  return {
    ...made,
    type: shape,
    position,
    ...(from.width && from.height && shape === 'box' ? { width: from.width, height: from.height } : {}),
    data: { ...made.data, label: nameIn(from.data.label, layer, to, naming) || made.data.label, columns: from.data.columns },
  }
}
