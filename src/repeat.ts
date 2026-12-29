import { type BoardEdge, type BoardNode, LAYERS, type Naming } from './model'

const WORDS = /[\p{L}\p{N}]+/gu
/** Words that say what kind of thing something is, not what it is about. */
const PLAIN = new Set([...LAYERS, 'table', 'tabla', 'raw', 'the', 'and', 'de', 'la', 'el', 'to', 'of'])

/**
 * What a selection is about: the word most of its names share, as in `orders_raw`, `Clean orders` and
 * `orders_curated`. Only a guess, to be written over.
 */
export function commonName(nodes: BoardNode[], naming: Naming): string {
  const plain = new Set([...PLAIN, ...LAYERS.flatMap((l) => naming[l].toLowerCase().match(WORDS) ?? [])])
  const count = new Map<string, number>()
  for (const n of nodes) {
    if (n.type === 'zone' || n.type === 'note') continue
    for (const w of new Set(n.data.label.toLowerCase().match(WORDS) ?? [])) {
      if (w.length > 1 && !plain.has(w) && !/^\d+$/.test(w)) count.set(w, (count.get(w) ?? 0) + 1)
    }
  }
  // The one in most names, then the longest; among equals, the first that was read.
  let best = ''
  for (const [w, n] of count) {
    const had = count.get(best) ?? 0
    if (n > had || (n === had && w.length > best.length)) best = w
  }
  return best
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** One name for another wherever it stands as a word, written the way it was: `Orders` gives `Customers`, `ORDERS` gives `CUSTOMERS`. */
export function renamed(text: string, from: string, to: string): string {
  const [old, name] = [from.trim(), to.trim()]
  if (!old || !text) return text
  const word = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(old)}(?![\\p{L}\\p{N}])`, 'giu')
  return text.replace(word, (said) => {
    if (said === old) return name
    if (said === said.toUpperCase() && said !== said.toLowerCase()) return name.toUpperCase()
    if (said[0] !== said[0]!.toLowerCase()) return name[0]!.toUpperCase() + name.slice(1)
    return name
  })
}

/** The names written in a field, one after another: `customers, products`. */
export const namesIn = (text: string) => [...new Set(text.split(/[,;\n]+/).map((n) => n.trim()).filter(Boolean))]

/** Everything that is written on a piece, about another name. */
export function renamedNode(n: BoardNode, from: string, to: string): BoardNode {
  const say = (text: string) => renamed(text, from, to)
  const { label, sub, text, columns, aspects } = n.data
  return {
    ...n,
    data: {
      ...n.data,
      label: say(label),
      sub: say(sub),
      text: say(text),
      columns: say(columns),
      aspects: Object.fromEntries(Object.entries(aspects).map(([id, a]) => [id, { ...a, note: say(a.note) }])),
    },
  }
}

export function renamedEdge(e: BoardEdge, from: string, to: string): BoardEdge {
  const data = e.data!
  return {
    ...e,
    data: {
      ...data,
      label: renamed(data.label, from, to),
      aspects: Object.fromEntries(Object.entries(data.aspects).map(([id, a]) => [id, { ...a, note: renamed(a.note, from, to) }])),
    },
  }
}
