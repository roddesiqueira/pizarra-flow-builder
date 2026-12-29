import { t } from './i18n'

export const PERIODS = { second: 1, minute: 60, hour: 3600, day: 86_400 } as const
export const SIZES = { B: 1, KB: 1e3, MB: 1e6 } as const
export type Volume = { count: string; per: keyof typeof PERIODS; size: string; unit: keyof typeof SIZES; peak: string }
export const emptyVolume = (): Volume => ({ count: '', per: 'second', size: '', unit: 'KB', peak: '' })

const LETTERS: Record<string, number> = { '': 1, k: 1e3, m: 1e6, b: 1e9 }

/** Reads `80k`, `1.5M`, `200,000,000`… Null when it is not a number above zero. */
export function readNumber(text: string): number | null {
  const [, digits = '', letter = ''] = /^\s*([\d.,\s]*\d)\s*([kmb]?)\s*$/i.exec(text) ?? []
  const plain = digits.replace(/\s/g, '')
  // Commas or dots every three digits only separate thousands; a lone dot is always the decimal one, and so is the comma of 0,125.
  const thousands = /^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(plain) ? ',' : /^[1-9]\d{0,2}(\.\d{3}){2,}$/.test(plain) ? '.' : ''
  const n = Number(thousands ? plain.replaceAll(thousands, '') : plain.replace(',', '.')) * LETTERS[letter.toLowerCase()]!
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Three figures are more than enough for an estimate. */
const short = (n: number) => String(Number(n.toPrecision(3)))

function scaled(n: number, steps: string[]) {
  let i = 0
  // 999.6 would be written as 1000.
  while (i < steps.length - 1 && Number(n.toPrecision(3)) >= 1000) {
    n /= 1000
    i++
  }
  return [short(n), steps[i]!] as const
}

export const writeCount = (n: number) => scaled(n, ['', 'k', 'M', 'B', 'T']).join('')
export const writeBytes = (n: number) => scaled(n, ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB']).join(' ')

/** What a flow comes to, before anything compresses it. Null until there is a number of events and a size. */
export function volumeOf(v: Volume) {
  const count = readNumber(v.count)
  const size = readNumber(v.size)
  if (!count || !size) return null
  const events = count / PERIODS[v.per]
  const bytes = events * size * SIZES[v.unit]
  const peak = Math.max(1, readNumber(v.peak) ?? 1)
  return {
    events: `${writeCount(events)}/s`,
    speed: `${writeBytes(bytes)}/s`,
    peak: peak > 1 ? { events: `${writeCount(events * peak)}/s`, speed: `${writeBytes(bytes * peak)}/s` } : null,
    day: writeBytes(bytes * 86_400),
    year: writeBytes(bytes * 86_400 * 365),
  }
}

/** In either language: a board can be gone on with in the other one. */
const WRITTEN = /(?:^| · )[\d.]+[kMBT]? (?:events|eventos)\/s(?: · [\d.]+ [KMGTPE]?B\/s)?$/

/** The label of an arrow with its volume: in place of the one it had, and after anything else written there. */
export const withVolume = (label: string, { events, speed }: { events: string; speed: string }) =>
  [label.trim().replace(WRITTEN, ''), `${events.replace('/s', ` ${t('events/s')}`)} · ${speed}`].filter(Boolean).join(' · ')
