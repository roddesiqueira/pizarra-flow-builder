import { useReactFlow } from '@xyflow/react'
import { ChevronDown, ChevronUp, Circle, CircleCheck, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { PROMPTS } from './prompts'
import { type CheckGroup, reviewBoard } from './review'
import { Splitter } from './Splitter'
import { useBoard } from './store'
import { VolumeTab } from './VolumeTab'

export type Tab = 'prompt' | 'notes' | 'volume' | 'checklist'

export type Clock = { left: number; running: boolean; toggle: () => void; reset: (minutes?: number) => void }

/** Counts against the wall clock, so a sleeping tab does not lose time. */
export function useClock(minutes: number, boardId: string): Clock {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [left, setLeft] = useState(minutes * 60)
  useEffect(() => {
    if (endsAt === null) return
    const tick = () => setLeft(Math.ceil((endsAt - Date.now()) / 1000))
    tick()
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [endsAt])
  // biome-ignore lint: a different board starts with its own fresh clock
  useEffect(() => {
    setEndsAt(null)
    setLeft(minutes * 60)
  }, [boardId])
  return {
    left,
    running: endsAt !== null,
    toggle: () => setEndsAt(endsAt === null ? Date.now() + left * 1000 : null),
    reset: (m = minutes) => {
      setEndsAt(null)
      setLeft(m * 60)
    },
  }
}

export const formatClock = (s: number) => {
  const a = Math.abs(s)
  return `${s < 0 ? '+' : ''}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`
}

function PromptTab() {
  const prompt = useBoard((s) => s.practice.prompt)
  const { setPractice } = useBoard.getState()
  return (
    <div className="prompt-tab">
      <div className="prompt-list">
        <h3>Practice prompts</h3>
        {PROMPTS.map((p) => (
          <button
            key={p.title}
            type="button"
            aria-pressed={prompt === p.body}
            disabled={prompt !== '' && !PROMPTS.some((x) => x.body === prompt)}
            title={prompt !== '' && !PROMPTS.some((x) => x.body === prompt) ? 'Clear your own prompt first' : undefined}
            onClick={() => setPractice({ prompt: p.body })}
          >
            {p.title}
          </button>
        ))}
      </div>
      <textarea
        aria-label="Prompt"
        value={prompt}
        placeholder="Pick a prompt on the left, or paste your own here."
        onChange={(e) => setPractice({ prompt: e.target.value })}
      />
    </div>
  )
}

function NotesTab() {
  const notes = useBoard((s) => s.practice.notes)
  const { setPractice } = useBoard.getState()
  return (
    <textarea
      className="notes-tab"
      aria-label="Notes"
      value={notes}
      placeholder={'Requirements, numbers and assumptions.\n\nVolume: \nLatency: \nWho reads it: \nWhat can go wrong: '}
      onChange={(e) => setPractice({ notes: e.target.value })}
    />
  )
}

const GROUPS: { id: CheckGroup; title: string; hint?: string }[] = [
  { id: 'shape', title: 'Shape of the design' },
  { id: 'each', title: 'Decisions, piece by piece', hint: 'On the piece, on its arrows, or on a zone around it.' },
  { id: 'once', title: 'At least once', hint: 'On any piece, arrow or zone.' },
  { id: 'extra', title: 'Bring up if it fits', hint: 'Not every case needs them.' },
]

function ChecklistTab({ onDecision }: { onDecision: () => void }) {
  const nodes = useBoard((s) => s.nodes)
  const edges = useBoard((s) => s.edges)
  const aspects = useBoard((s) => s.aspects)
  const checks = useMemo(() => reviewBoard(nodes, edges, aspects), [nodes, edges, aspects])
  const { select, setAsked, setOpenAspect } = useBoard.getState()
  const { fitView } = useReactFlow()
  return (
    <div className="checklist">
      {GROUPS.map((g) => ({ ...g, items: checks.filter((c) => c.group === g.id) })).map((g) => (
        <section key={g.id}>
          <h3>
            {g.title}{' '}
            {g.id !== 'extra' && g.items.length > 0 && (
              <span>
                {g.items.filter((c) => c.ok).length} of {g.items.length}
              </span>
            )}
          </h3>
          {g.hint && <p className="hint">{g.items.length ? g.hint : 'They show up as you draw.'}</p>}
          <ul>
            {g.items.map((c) => (
              <li key={c.id} className={c.ok ? 'is-ok' : ''}>
                <button
                  type="button"
                  disabled={!c.aspect && !c.nodeIds?.length}
                  onClick={() => {
                    let ids = [...(c.nodeIds ?? []), ...(c.edgeIds ?? [])]
                    if (c.aspect && ids.length) {
                      // A decision is edited on one component or arrow at a time; clicking again goes to the next.
                      const now = ids.findIndex((id) => [...nodes, ...edges].find((x) => x.id === id)?.selected)
                      ids = [ids[(now + 1) % ids.length]!]
                    }
                    // With nowhere to go, it opens on what is selected, if decisions can be written on it.
                    const picked = [...nodes, ...edges].filter((x) => x.selected)
                    const here = picked.length === 1 && !(picked[0]!.type === 'note')
                    if (ids.length || c.onBoard || !here) select(ids)
                    setAsked(c.aspect && !c.onBoard && !ids.length && !here ? c.aspect : null)
                    // An arrow is brought into view by its two ends.
                    const ends = ids.flatMap((id) => {
                      const e = edges.find((x) => x.id === id)
                      return e ? [e.source, e.target] : [id]
                    })
                    if (ends.length) void fitView({ nodes: ends.map((id) => ({ id })), maxZoom: 1.1, padding: 90, duration: 250 })
                    if (!c.aspect) return
                    onDecision()
                    setOpenAspect(c.aspect)
                    setTimeout(() => document.querySelector('.aspect.is-open')?.scrollIntoView({ block: 'nearest' }), 50)
                  }}
                >
                  {c.ok ? <CircleCheck size={15} aria-label="Done" /> : <Circle size={15} aria-label={g.id === 'extra' ? 'Not used' : 'Missing'} />}
                  <span>
                    {c.text}
                    {c.count && <> <b>{c.count}</b></>}
                    <small>{c.about}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="hint">This only checks what is on the board, not whether the design is right. If something does not apply, say so in your own words and it counts.</p>
    </div>
  )
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'prompt', label: 'Prompt' },
  { id: 'notes', label: 'Notes' },
  { id: 'volume', label: 'Volume' },
  { id: 'checklist', label: 'Checklist' },
]

type Props = { tab: Tab | null; setTab: (t: Tab | null) => void; clock: Clock; onDecision: () => void }

export function PracticePanel({ tab, setTab, clock, onDecision }: Props) {
  const minutes = useBoard((s) => s.practice.minutes)
  const { setPractice } = useBoard.getState()
  return (
    <section className={`practice ${tab ? 'is-open' : ''}`} aria-label="Practice">
      {tab && <Splitter side="bottom" />}
      <div className="practice-bar">
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(tab === t.id ? null : t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="clock">
          <select
            aria-label="Session length"
            value={minutes}
            onChange={(e) => {
              const m = Number(e.target.value)
              setPractice({ minutes: m })
              clock.reset(m)
            }}
          >
            {[...new Set([15, 30, 45, 60, 90, minutes])].sort((a, b) => a - b).map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
          <output aria-live="off" className={clock.left < 0 ? 'is-over' : clock.left <= 300 ? 'is-low' : ''}>{formatClock(clock.left)}</output>
          <button type="button" className="icon" aria-label={clock.running ? 'Pause timer' : 'Start timer'} onClick={clock.toggle}>
            {clock.running ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button type="button" className="icon" aria-label="Reset timer" onClick={() => clock.reset()}>
            <RotateCcw size={15} />
          </button>
        </div>
        <button type="button" className="icon" aria-label={tab ? 'Close panel' : 'Open panel'} onClick={() => setTab(tab ? null : 'prompt')}>
          {tab ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      </div>
      {tab && (
        <div className="practice-body">
          {tab === 'prompt' && <PromptTab />}
          {tab === 'notes' && <NotesTab />}
          {tab === 'volume' && <VolumeTab />}
          {tab === 'checklist' && <ChecklistTab onDecision={onDecision} />}
        </div>
      )}
    </section>
  )
}
