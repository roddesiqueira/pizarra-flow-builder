import { useSyncExternalStore } from 'react'
import { ES } from './es'

export type Lang = 'en' | 'es'
export const LANGS: { id: Lang; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
]

const KEY = 'pizarra:lang'
const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.id === v)

/** The one picked before; otherwise the one of the browser. */
function usual(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (isLang(saved)) return saved
  } catch {
    /* storage blocked: the browser's language still applies */
  }
  return typeof navigator !== 'undefined' && /^es\b/i.test(navigator.language ?? '') ? 'es' : 'en'
}

let lang: Lang = usual()
const listeners = new Set<() => void>()
const mark = () => {
  if (typeof document !== 'undefined') document.documentElement.lang = lang
}
mark()

export const language = () => lang

export function setLanguage(next: Lang) {
  if (next === lang) return
  lang = next
  mark()
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* it still applies until the page is closed */
  }
  for (const tell of listeners) tell()
}

/** The language the app is written in, for what has to be drawn again when it changes. */
export const useLanguage = () =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell)
      return () => listeners.delete(tell)
    },
    language,
  )

type Vars = Record<string, string | number>
const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all)) : text)

/**
 * The text in the language of the app. The English text is its own key, so the code reads as what the screen says;
 * what has no translation stays in English. `{name}` is replaced with the value given for it.
 */
export const t = (text: string, vars?: Vars) => fill(lang === 'es' ? (ES[text] ?? text) : text, vars)

/** Marks a text kept in a list for later: it is translated where it is shown, with `t`. */
export const tk = (text: string) => text

/** A text with pieces in it that are not text: each `{name}` gives way to the piece of that name, such as a key drawn as one. */
export function tParts<T>(text: string, parts: Record<string, T>): (string | T)[] {
  return t(text)
    .split(/(\{\w+\})/)
    .filter(Boolean)
    .map((piece) => {
      const name = /^\{(\w+)\}$/.exec(piece)?.[1]
      return name && name in parts ? parts[name]! : piece
    })
}
