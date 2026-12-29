import {
  Background, BackgroundVariant, type Connection, ConnectionMode, Controls, type FinalConnectionState, ReactFlow, ReactFlowProvider,
  SelectionMode, useReactFlow,
} from '@xyflow/react'
import {
  Brush, CircleHelp, Cloud, CloudAlert, FileJson, FileText, Group, Image, PanelLeft, PanelRight, Presentation, Redo2, SquareDashed, StickyNote, Tags, Undo2, Waypoints, X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Appearance } from './Appearance'
import { ArrowMarkers, ArrowWays, edgeTypes, LitContext } from './edges'
import { exportJson, exportMarkdown, exportPng } from './exporting'
import { GuideLines } from './GuideLines'
import { LANGS, type Lang, language, setLanguage, t, tParts } from './i18n'
import { Inspector } from './Inspector'
import { Legend } from './Legend'
import { keys } from './keys'
import { type CatalogItem, createNode, DEFAULT_SIZE, facing, type BoardEdge, type BoardNode, offered, PIPELINE, rectOf, SHAPE, stackZones } from './model'
import { nodeTypes } from './nodes'
import { DRAG_TYPE, dragging, Palette } from './Palette'
import { PipelineMenu } from './PipelineMenu'
import { formatClock, PracticePanel, type Tab, useClock } from './PracticePanel'
import { Presenter } from './Presenter'
import { QuickAdd, type QuickAddAt } from './QuickAdd'
import { canReplace, differs, ReplaceContext } from './replace'
import { type Asked, ReplaceAsk } from './ReplaceAsk'
import { focusNode, MIN_ZOOM, useReveal } from './reveal'
import { Splitter } from './Splitter'
import { Stages } from './Stages'
import { useBoard } from './store'
import { type Lit, litZone, traceOf, zonesInOrder } from './walk'

/** A phone or a small tablet, where the side panels do not fit beside the board. The same width as in styles.css. */
const isSmall = () => typeof matchMedia === 'function' && matchMedia('(max-width: 900px)').matches

/** In English: they are translated where they are shown. */
export const SHORTCUTS: [string, string][] = [
  ['/', 'Add a component by name'],
  ['Right-click or double-click', 'Add a component right there'],
  ['Drag an arrow to empty space', 'Add the next component, already connected. Arrows can also leave from the top and the bottom'],
  ['1 – 6', 'Source, Transform, Storage, Quality, Consumer, Queue'],
  ['R', 'Replace the selected component with another. It keeps its arrows'],
  ['Drop a component on another', 'Replace it, or add the new one separately'],
  ['Drop a component on an arrow', 'Put it in the middle: the arrow goes through it'],
  ['L', 'Add the table of the next layer after a bronze or a silver one, named after it'],
  ['Enter or double-click', 'Rename the selected item'],
  ['Enter in a description or a note', 'New line. Esc, ⌘Enter or a click outside keep the text'],
  ['Drag inside a zone', 'Moves the board. A zone is moved from its upper band or its edge'],
  ['Shift + drag', 'Select several items'],
  ['⌘ click', 'Add a component or an arrow to the selection'],
  ['F', 'Follow the data: what comes before and after the selected component'],
  ['P', 'Present: ← → go from zone to zone, ↑ ↓ from stage to stage, Esc ends'],
  ['⌘A', 'Select everything'],
  ['⌘D', 'Duplicate'],
  ['⌘C  ⌘X  ⌘V', 'Copy, cut and paste, also between boards and browser tabs'],
  ['⌥⌘C  ⌥⌘V', 'Copy the decisions of one piece and paste them on the selected ones'],
  ['⌘Z  ⇧⌘Z', 'Undo and redo'],
  ['⌫', 'Delete'],
]

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) && !t.matches('[type=checkbox]')))

/** Always the same object: with a new one, the library would drop the zoom it has been asked for. */
const FIT = { maxZoom: 1, padding: 48 }

const dimmed = new WeakMap<object, object>()
/** What does not stand out, dimmed. What has not changed stays the same object, so it is not drawn again. */
function dim<T extends { id: string }>(xs: T[], on?: Set<string>): T[] {
  if (!on) return xs
  return xs.map((x) => {
    if (on.has(x.id)) return x
    if (!dimmed.has(x)) dimmed.set(x, { ...x, className: 'is-dim' })
    return dimmed.get(x) as T
  })
}

function Workspace() {
  const nodes = useBoard((s) => s.nodes)
  const edges = useBoard((s) => s.edges)
  const boardId = useBoard((s) => s.boardId)
  const name = useBoard((s) => s.name)
  const save = useBoard((s) => s.save)
  const canUndo = useBoard((s) => s.past.length > 0)
  const canRedo = useBoard((s) => s.future.length > 0)
  const look = useBoard((s) => s.look)
  const zonesCarry = useBoard((s) => s.zonesCarry)
  const minutes = useBoard((s) => s.practice.minutes)
  const store = useBoard.getState()

  const flow = useReactFlow<BoardNode, BoardEdge>()
  const reveal = useReveal()
  const stages = useBoard((s) => s.stages)
  const following = useBoard((s) => s.following)
  /** The zone being shown, or null in it for the whole design. */
  const [present, setPresent] = useState<{ zone: string | null } | null>(null)
  const viewBefore = useRef<ReturnType<typeof flow.getViewport> | null>(null)
  const zones = useMemo(() => (present ? zonesInOrder(nodes) : []), [present, nodes])
  const step = present ? 1 + zones.findIndex((z) => z.id === present.zone) : 0
  const shown = zones[step - 1]
  const picked = nodes.filter((n) => n.selected)
  const origin = following && !present && picked.length === 1 && picked[0]!.type !== 'zone' ? picked[0]! : undefined
  // biome-ignore lint/correctness/useExhaustiveDependencies: only which component it is matters, not where it has been moved to
  const trace = useMemo(() => (origin ? traceOf(origin.id, edges) : null), [origin?.id, edges])
  const inZone = useMemo(() => (shown ? litZone(shown.id, nodes, edges) : null), [shown, nodes, edges])
  // Zones are only the background here, so they stay as they are.
  const background = JSON.stringify(trace ? nodes.filter((n) => n.type === 'zone').map((n) => n.id) : [])
  // biome-ignore lint/correctness/useExhaustiveDependencies: only which component it is matters, not where it has been moved to
  const onTrace = useMemo(
    (): Lit | null =>
      trace && origin ? { nodes: new Set([origin.id, ...trace.before, ...trace.after, ...(JSON.parse(background) as string[])]), edges: trace.edges } : null,
    [trace, origin?.id, background],
  )
  const lit = inZone ?? onTrace
  const canvas = useRef<HTMLDivElement>(null)
  // On a small screen the panels lie over the board, so they start closed.
  const [left, setLeft] = useState(() => !isSmall())
  const [right, setRight] = useState(() => !isSmall())
  const [tab, setTab] = useState<Tab | null>(null)
  const [help, setHelp] = useState(false)
  const [styling, setStyling] = useState(false)
  const [quick, setQuick] = useState<QuickAddAt | null>(null)
  /** The component under what is being dragged, and then the question about it. */
  const [over, setOver] = useState<string | null>(null)
  /** The arrow under what is being dragged: let go of there, it goes in the middle of it. */
  const [overEdge, setOverEdge] = useState<string | null>(null)
  const drawnEdges = useMemo(() => {
    const drawn = dim(edges, lit?.edges)
    return overEdge ? drawn.map((e) => (e.id === overEdge ? { ...e, className: 'is-drop' } : e)) : drawn
  }, [edges, lit, overEdge])
  const [question, setQuestion] = useState<Asked | null>(null)
  const asked = question && nodes.some((n) => n.id === question.id) ? question : null
  const target = asked?.id ?? over
  const drawnNodes = useMemo(() => {
    const drawn = dim(stackZones(nodes), lit?.nodes)
    return target ? drawn.map((n) => (n.id === target ? { ...n, className: 'is-target' } : n)) : drawn
  }, [nodes, lit, target])
  const [message, setMessage] = useState('')
  const [exporting, setExporting] = useState(false)
  const clock = useClock(minutes, boardId)
  /** The arrow whose end is being moved. */
  const reconnecting = useRef<string | null>(null)
  const pointer = useRef<{ x: number; y: number } | null>(null)
  // Decided once per board: turning it on later would move the view when the first item is added.
  const fitOnOpen = useMemo(() => useBoard.getState().boardId === boardId && useBoard.getState().nodes.length > 0, [boardId])

  const startPresenting = () => {
    if (!nodes.length) return
    viewBefore.current = flow.getViewport()
    store.select([])
    store.setEditing(null)
    setQuick(null)
    setQuestion(null)
    setHelp(false)
    setStyling(false)
    // The arrow keys would move the component that has the focus.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    setPresent({ zone: null })
  }
  const stopPresenting = () => {
    setPresent(null)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    const view = viewBefore.current
    // Once the panels are back and the canvas has its size again.
    if (view) setTimeout(() => void flow.setViewport(view), 60)
  }
  const goBy = (by: number) => {
    const to = step + by
    if (to >= 0 && to <= zones.length) setPresent({ zone: zones[to - 1]?.id ?? null })
  }
  const openStage = stages.find((s) => !s.content)?.id
  // It is about one component of what is open: it does not come back with an undo, nor go on to another stage.
  const gone = !!question && !asked
  useEffect(() => setQuestion(null), [boardId, openStage, gone])
  const presenting = !!present
  const zone = shown?.id
  useEffect(() => {
    if (!presenting) return
    // On an empty stage it would wait for the first component and move the view then.
    const show = () => useBoard.getState().nodes.length && void flow.fitView({ ...(zone ? { nodes: [{ id: zone }] } : {}), maxZoom: 1.6, padding: 72, duration: 450 })
    // After the panels have gone and a stage just opened has been measured.
    const id = setTimeout(show, 80)
    let again: ReturnType<typeof setTimeout>
    const onResize = () => {
      clearTimeout(again)
      again = setTimeout(show, 120)
    }
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(id)
      clearTimeout(again)
      window.removeEventListener('resize', onResize)
    }
  }, [presenting, zone, openStage, flow])

  const replacing = quick?.replace
  const closeQuick = useCallback(() => {
    setQuick(null)
    if (replacing) focusNode(replacing)
  }, [replacing])
  const closeQuestion = useCallback(() => setQuestion(null), [])
  useEffect(() => {
    const onEnd = () => {
      dragging.item = null
      setOver(null)
      setOverEdge(null)
    }
    window.addEventListener('dragend', onEnd)
    return () => window.removeEventListener('dragend', onEnd)
  }, [])

  /** The list goes beside the component, so what is being replaced can be seen. */
  const openReplace = useCallback((id: string) => {
    const r = document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect()
    if (r) setQuick({ x: r.right + 14, y: r.top, replace: id })
  }, [])
  const replace = (id: string, item: CatalogItem) => {
    store.replace(id, item)
    store.select([id])
    focusNode(id)
  }
  /** The component an item would replace if it were let go of here. */
  const targetAt = (el: EventTarget, item: CatalogItem | null) => {
    const id = el instanceof Element && el.closest<HTMLElement>('.react-flow__node')?.dataset.id
    const node = id && item ? useBoard.getState().nodes.find((n) => n.id === id) : undefined
    return node && item && differs(node.data, item) ? node.id : null
  }
  /** The arrow an item would go in the middle of. Zones and notes are not part of a flow. */
  const edgeAt = (el: EventTarget, item: CatalogItem | null) => {
    if (!(el instanceof Element) || !item || item.kind === 'zone' || item.kind === 'note') return null
    const id = el.closest<SVGElement>('.react-flow__edge')?.dataset.id ?? el.closest<HTMLElement>('.edge-label')?.dataset.edge
    return id && useBoard.getState().edges.some((e) => e.id === id) ? id : null
  }
  const ask = (id: string, item: CatalogItem, drop: { x: number; y: number }) => {
    const node = document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)!.getBoundingClientRect()
    setQuestion({ id, item, drop, node, canvas: canvas.current!.getBoundingClientRect() })
  }
  const stylingButton = useRef<HTMLButtonElement>(null)
  const closeStyling = useCallback(() => {
    // Only the keyboard and its own buttons leave the focus inside; a click elsewhere takes it there.
    if (document.activeElement?.closest('#appearance')) stylingButton.current?.focus({ preventScroll: true })
    setStyling(false)
  }, [])

  const centreOf = () => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }

  /** Drops the item centred on a point of the screen, stepping aside if something is already there. */
  const addAt = (item: CatalogItem, screen: { x: number; y: number }, link?: QuickAddAt['connect'], avoid = false, onto?: string | null) => {
    const p = flow.screenToFlowPosition(screen)
    const shape = SHAPE[item.kind]
    const size = DEFAULT_SIZE[shape]
    const upright = link?.side === 'top' || link?.side === 'bottom'
    const position = link && !upright
      ? { x: link.as === 'source' ? p.x : p.x - size.width, y: p.y - (shape === 'tile' ? 28 : size.height / 2) }
      : { x: p.x - size.width / 2, y: upright ? p.y - (link.side === 'top' ? size.height : 0) : p.y - size.height / 2 }
    if (avoid && shape !== 'zone') {
      const taken = useBoard.getState().nodes.filter((n) => n.type !== 'zone').map(rectOf)
      const menu = document.getElementById('pipeline-items')?.getBoundingClientRect()
      if (menu?.width) {
        const from = flow.screenToFlowPosition({ x: menu.left, y: menu.top })
        const to = flow.screenToFlowPosition({ x: menu.right, y: menu.bottom })
        taken.push({ ...from, width: to.x - from.x, height: to.y - from.y })
      }
      const hits = () =>
        taken.some(
          (r) =>
            position.x < r.x + r.width + 16 && position.x + size.width + 16 > r.x &&
            position.y < r.y + r.height + 16 && position.y + size.height + 16 > r.y,
        )
      // To the right while it can still be seen, then on the next row.
      const r = canvas.current!.getBoundingClientRect()
      const edge = flow.screenToFlowPosition({ x: r.right, y: r.top }).x - 16
      const start = position.x
      while (hits()) {
        position.x += 24
        if (position.x + size.width <= edge) continue
        position.x = start
        position.y += 24
      }
    }
    if (shape === 'zone') {
      // Two zones in exactly the same place look like one.
      const zones = useBoard.getState().nodes.filter((n) => n.type === 'zone')
      while (zones.some((z) => Math.abs(z.position.x - position.x) < 16 && Math.abs(z.position.y - position.y) < 16)) {
        position.x += 32
        position.y += 32
      }
    }
    const node = createNode(item, { x: Math.round(position.x), y: Math.round(position.y) })
    if (!onto || !store.splitEdge(onto, node)) store.addNode(node, link)
    // Looking for a free place can end out of view.
    if (avoid) reveal()
  }
  const addInView = (item: CatalogItem) => addAt(item, centreOf(), undefined, true)

  /** The keyboard stays on the node that had it, so after a copy it has to follow the copy. */
  const followCopy = () => {
    reveal()
    const had = document.activeElement
    if (!(had instanceof HTMLElement) || !had.matches('.react-flow__node')) return
    had.blur()
    const copies = useBoard.getState().nodes.filter((n) => n.selected)
    if (copies.length !== 1) return
    const find = () => document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(copies[0]!.id)}"]`)
    // Once the canvas has measured it and made it visible.
    setTimeout(() => document.activeElement === document.body && find()?.focus({ preventScroll: true }), 60)
  }

  const openQuick = () => {
    const r = canvas.current!.getBoundingClientRect()
    const p = pointer.current
    const inside = p && p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom
    setQuick(inside ? { ...p } : centreOf())
  }

  const runExport = async () => {
    setExporting(true)
    try {
      await exportPng()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('The image could not be exported.'))
    } finally {
      setExporting(false)
    }
  }

  // The handler reads fresh state each time, so it is re-attached on every render on purpose.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (quick) {
        // The search field handles its own keys; this is for when the focus has left it.
        if (e.key === 'Escape') closeQuick()
        return
      }
      if (asked) {
        if (e.key === 'Escape') {
          setQuestion(null)
          focusNode(asked.id)
        }
        return
      }
      if (present) {
        if (e.metaKey || e.ctrlKey || e.altKey) return
        const onControl = e.target instanceof HTMLElement && e.target.closest('button')
        const at = stages.findIndex((s) => !s.content)
        if (e.key === 'Escape' || e.key.toLowerCase() === 'p') stopPresenting()
        else if (['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !onControl)) goBy(1)
        else if (['ArrowLeft', 'PageUp'].includes(e.key)) goBy(-1)
        else if (e.key === 'ArrowDown' && stages[at + 1]) store.openStage(stages[at + 1]!.id)
        else if (e.key === 'ArrowUp' && at > 0) store.openStage(stages[at - 1]!.id)
        else return
        e.preventDefault()
        return
      }
      if (isTyping(e.target)) return
      if (e.key === 'Escape') {
        if (help) setHelp(false)
        else if (styling) closeStyling()
        else if (following) store.toggleFollowing()
        return
      }
      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()
      const s = useBoard.getState()
      // By the key itself: with Alt, a Mac writes another letter.
      if (mod && e.altKey && (e.code === 'KeyC' || e.code === 'KeyV')) {
        const picked = [...s.nodes, ...s.edges].filter((x) => x.selected).map((x) => x.id)
        if (e.code === 'KeyV') s.pasteAspects(picked)
        else if (picked.length === 1) s.copyAspects(picked[0]!)
        e.preventDefault()
        return
      }
      if (mod) {
        if (key === 'z') e.shiftKey ? s.redo() : s.undo()
        else if (key === 'y') s.redo()
        else if (key === 'd') {
          s.duplicate()
          followCopy()
        }
        else if (key === 'a') s.selectAll()
        // Copy, cut and paste are left to the browser, which then says what is on the clipboard: see below.
        else return
        e.preventDefault()
        return
      }
      if (e.altKey) return
      if (key === '/') {
        e.preventDefault()
        openQuick()
        return
      }
      if (key === 'f' || key === 'p') {
        e.preventDefault()
        if (key === 'f') s.toggleFollowing()
        else startPresenting()
        return
      }
      if (key === 'l') {
        const picked = s.nodes.filter((n) => n.selected)
        if (picked.length !== 1 || !s.addNextLayer(picked[0]!.id)) return
        e.preventDefault()
        reveal()
        return
      }
      if (key === 'r') {
        const picked = s.nodes.filter((n) => n.selected)
        if (picked.length !== 1 || !canReplace(picked[0]!.data)) return
        e.preventDefault()
        openReplace(picked[0]!.id)
        return
      }
      const quickItem = /^[1-6]$/.test(key) ? PIPELINE[Number(key) - 1] : undefined
      if (quickItem) {
        e.preventDefault()
        addInView(offered(quickItem))
        return
      }
      const onButton = e.target instanceof HTMLElement && e.target.closest('button, a, summary, #appearance')
      if ((key === 'enter' || key === 'f2') && !onButton) {
        const picked = [...s.nodes, ...s.edges].filter((x) => x.selected)
        if (picked.length !== 1) return
        e.preventDefault()
        s.setEditing(picked[0]!.id)
      }
    }
    // Through the clipboard of the system, so that what is copied can be pasted in another tab or window.
    const busy = (e: ClipboardEvent) => !!quick || !!asked || !!present || isTyping(e.target)
    const onCopy = (e: ClipboardEvent) => {
      // Text that is selected on the page is what the browser copies.
      if (busy(e) || window.getSelection()?.toString()) return
      const text = useBoard.getState().copy()
      if (!text || !e.clipboardData) return
      e.clipboardData.setData('text/plain', text)
      e.preventDefault()
      if (e.type === 'cut') useBoard.getState().removeSelected()
    }
    const onPaste = (e: ClipboardEvent) => {
      if (busy(e)) return
      // A browser that does not hand the text over still pastes what was copied in this tab.
      if (!useBoard.getState().paste(e.clipboardData?.getData('text/plain') || undefined)) return
      e.preventDefault()
      followCopy()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('copy', onCopy)
    document.addEventListener('cut', onCopy)
    document.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('copy', onCopy)
      document.removeEventListener('cut', onCopy)
      document.removeEventListener('paste', onPaste)
    }
  })

  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => setMessage(''), 6000)
    return () => clearTimeout(id)
  }, [message])

  useEffect(() => {
    document.title = `${name || t('Untitled board')} · Pizarra - Flow Builder`
  }, [name])

  const valid = (c: Connection | BoardEdge) => {
    if (c.source === c.target) return false
    // Drawing an arrow that is already there moves it. Only another arrow's end cannot be put on top of it.
    const moving = reconnecting.current
    // A new one goes from the right to the left, whichever end it is drawn from.
    if (!moving) return c.targetHandle !== (c.sourceHandle === 'left' ? 'left' : 'right')
    return !useBoard.getState().edges.some((e) => e.id !== moving && e.source === c.source && e.target === c.target)
  }

  const onConnectEnd = (e: MouseEvent | TouchEvent, state: FinalConnectionState) => {
    // Letting go of the end of an existing arrow just leaves it as it was.
    if (reconnecting.current || state.isValid || !state.fromNode || !state.fromHandle) return
    const p = 'changedTouches' in e ? e.changedTouches[0] : e
    if (!p) return
    // Anywhere on a component counts, not only its port.
    const under = document.elementFromPoint(p.clientX, p.clientY)
    if (!under || !canvas.current?.contains(under)) return
    const id = under.closest<HTMLElement>('.react-flow__node')?.dataset.id
    const over = useBoard.getState().nodes.find((n) => n.id === id)
    const side = state.fromHandle.id ?? null
    if (over && over.type !== 'zone') {
      store.connect(
        side !== 'left'
          ? { source: state.fromNode.id, target: over.id, sourceHandle: side, targetHandle: facing(side) }
          : { source: over.id, target: state.fromNode.id, sourceHandle: null, targetHandle: side },
      )
      return
    }
    // Next to a port that cannot take it.
    if (state.toNode) return
    setQuick({
      x: p.clientX,
      y: p.clientY,
      connect: { from: state.fromNode.id, as: side === 'left' ? 'target' : 'source', side },
    })
  }

  return (
    <div className={`app ${left ? '' : 'no-left'} ${right ? '' : 'no-right'} ${present ? 'is-presenting' : ''}`}>
      {!present && (
        <header className="topbar">
          <svg className="logo" viewBox="0 0 32 32" aria-hidden>
            <path d="M8 11h6v10h10" stroke="#11171c" strokeWidth="2.5" fill="none" />
            <circle cx="8" cy="11" r="3.5" fill="#ff3621" />
            <circle cx="24" cy="21" r="3.5" fill="#11171c" />
          </svg>
          <strong>Pizarra</strong>
          <span className="slash">/</span>
          <input
            className="board-name"
            aria-label={t('Board name')}
            value={name}
            placeholder={t('Untitled board')}
            onChange={(e) => store.setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <span className={`save save-${save}`} role="status">
            {save === 'error' ? <CloudAlert size={16} /> : <Cloud size={16} />}
            {save === 'saved' ? t('Saved') : save === 'saving' ? t('Saving…') : t('Not saved: browser storage is full or blocked')}
          </span>
          <div className="spacer" />
          <button type="button" className="ghost" title={t('A picture of the board')} onClick={runExport} disabled={exporting}>
            <Image size={15} /> <span>{exporting ? t('Exporting…') : 'PNG'}</span>
          </button>
          <button type="button" className="ghost" title={t('The board as a file that can be opened again')} onClick={exportJson}>
            <FileJson size={15} /> <span>JSON</span>
          </button>
          <button type="button" className="ghost" title={t('The design as a document: components, decisions and what the checklist still misses')} disabled={!nodes.length} onClick={exportMarkdown}>
            <FileText size={15} /> <span>{t('Doc')}</span>
          </button>
          <select className="lang" aria-label={t('Language')} title={t('Language')} value={language()} onChange={(e) => setLanguage(e.target.value as Lang)}>
            {LANGS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <button type="button" className="round" aria-label={t('Shortcuts')} aria-expanded={help} onClick={() => setHelp(!help)}>
            <CircleHelp size={18} />
          </button>
        </header>
      )}

      {left && !present && (
        <Palette
          onAdd={(item) => {
            addInView(item)
            // It was lying over the place where the component went.
            if (isSmall()) setLeft(false)
          }}
          onMessage={setMessage}
        />
      )}
      {left && !present && <Splitter side="left" />}

      <main>
        {!present && (
          <div className="toolbar">
            <button type="button" className="icon" aria-pressed={left} aria-label={t('Left panel')} title={t('Left panel')} onClick={() => setLeft(!left)}>
              <PanelLeft size={17} />
            </button>
            <div className="tool-group">
              <button type="button" className="icon" aria-label={t('Undo')} title={keys(t('Undo (⌘Z)'))} disabled={!canUndo} onClick={store.undo}>
                <Undo2 size={17} />
              </button>
              <button type="button" className="icon" aria-label={t('Redo')} title={keys(t('Redo (⇧⌘Z)'))} disabled={!canRedo} onClick={store.redo}>
                <Redo2 size={17} />
              </button>
              <i />
              <button type="button" className="icon" aria-label={t('Add a zone')} title={t('Add a zone')} onClick={() => addInView({ kind: 'zone', label: 'Zone' })}>
                <SquareDashed size={17} />
              </button>
              <button type="button" className="icon" aria-label={t('Add a note')} title={t('Add a note')} onClick={() => addInView({ kind: 'note', label: 'Note' })}>
                <StickyNote size={17} />
              </button>
              <i />
              <button type="button" className="icon" aria-pressed={look.decisions} aria-label={t('Show decisions on the board')} title={t('Show decisions on the board')} onClick={() => store.setLook({ decisions: !look.decisions })}>
                <Tags size={17} />
              </button>
              <button type="button" className="icon" aria-pressed={zonesCarry} aria-label={t('Zones move their content')} title={zonesCarry ? t('Zones move their content: on') : t('Zones move their content: off')} onClick={store.toggleZonesCarry}>
                <Group size={17} />
              </button>
              <button type="button" className="icon" aria-pressed={following} aria-label={t('Follow the data')} title={t('Follow the data through the selected component (F)')} onClick={store.toggleFollowing}>
                <Waypoints size={17} />
              </button>
            </div>
            <div className="tool-end">
              <button type="button" className="icon" aria-label={t('Present')} title={t('Present (P)')} disabled={!nodes.length} onClick={startPresenting}>
                <Presentation size={17} />
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  clock.toggle()
                  if (!clock.running && !tab) setTab('prompt')
                }}
              >
                {clock.running ? t('Pause {clock}', { clock: formatClock(clock.left) }) : clock.left < minutes * 60 ? t('Resume') : t('Start practice')}
              </button>
              <button
                ref={stylingButton}
                type="button"
                className="icon"
                aria-pressed={styling}
                aria-expanded={styling}
                aria-controls="appearance"
                aria-label={t('Board appearance')}
                title={t('Board appearance')}
                onClick={() => (styling ? closeStyling() : setStyling(true))}
              >
                <Brush size={17} />
              </button>
              <button type="button" className="icon" aria-pressed={right} aria-label={t('Right panel')} title={t('Right panel')} onClick={() => setRight(!right)}>
                <PanelRight size={17} />
              </button>
            </div>
          </div>
        )}

        <div
          ref={canvas}
          className="canvas"
          onPointerMove={(e) => {
            // Over the menu it points at nothing on the board.
            const onMenu = e.target instanceof Element && e.target.closest('.pipeline-menu, .stages, .follow, .appearance')
            pointer.current = onMenu ? null : { x: e.clientX, y: e.clientY }
          }}
          onPointerLeave={() => {
            pointer.current = null
          }}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
            const node = targetAt(e.target, dragging.item)
            setOver(node)
            setOverEdge(node ? null : edgeAt(e.target, dragging.item))
          }}
          onDragEnter={(e) => {
            // Letting go over the menu cancels.
            if (e.target instanceof Element && e.target.closest('.pipeline-menu')) {
              setOver(null)
              setOverEdge(null)
            }
          }}
          onDragLeave={(e) => {
            if (!(e.relatedTarget instanceof globalThis.Node && e.currentTarget.contains(e.relatedTarget))) {
              setOver(null)
              setOverEdge(null)
            }
          }}
          onDrop={(e) => {
            const raw = e.dataTransfer.getData(DRAG_TYPE)
            if (!raw) return
            e.preventDefault()
            const item = JSON.parse(raw) as CatalogItem
            const drop = { x: e.clientX, y: e.clientY }
            const id = targetAt(e.target, item)
            const edge = id ? null : edgeAt(e.target, item)
            setOver(null)
            setOverEdge(null)
            if (id) ask(id, item, drop)
            else if (edge) addAt(item, drop, undefined, false, edge)
            // Over one just like it there is nothing to replace, but it must not cover it either.
            else addAt(item, drop, undefined, canReplace(item) && e.target instanceof Element && !!e.target.closest('.react-flow__node:not(.react-flow__node-zone)'))
          }}
        >
          <ArrowMarkers />
          <ReplaceContext value={openReplace}>
          <LitContext value={lit}>
            <ArrowWays>
              <ReactFlow<BoardNode, BoardEdge>
                key={boardId}
                nodes={drawnNodes}
                edges={drawnEdges}
                nodesDraggable={!present}
                nodesConnectable={!present}
                nodesFocusable={!present}
                edgesFocusable={!present}
                edgesReconnectable={!present}
                elementsSelectable={!present}
                selectionKeyCode={present ? null : 'Shift'}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodesChange={store.onNodesChange}
                // The question stays where it was asked, so it goes when the board moves from under it.
                onMove={closeQuestion}
                onEdgesChange={store.onEdgesChange}
                // Drawn from the left, it brings in what comes before.
                onConnect={(c) =>
                  store.connect(
                    c.sourceHandle === 'left'
                      ? { source: c.target, sourceHandle: c.targetHandle, target: c.source, targetHandle: c.sourceHandle }
                      : c,
                  )
                }
                onConnectEnd={onConnectEnd}
                onReconnectStart={(_, edge) => {
                  reconnecting.current = edge.id
                }}
                onReconnectEnd={() => {
                  reconnecting.current = null
                }}
                onReconnect={(old, c) => store.reconnect(old.id, c)}
                isValidConnection={valid}
                onNodeDragStart={(_, node, dragged) => store.beginGesture('move', [node.id, ...dragged.map((n) => n.id)], Math.min(10, Math.max(3, 5 / flow.getZoom())))}
                onNodeDragStop={store.endGesture}
                onBeforeDelete={async ({ nodes: n, edges: e }) => {
                  if (n.length || e.length) store.commit()
                  return true
                }}
                onNodeDoubleClick={(e, node) => {
                  if (e.target instanceof Element && e.target.closest('input, textarea, button, .react-flow__handle, .react-flow__resize-control')) return
                  if (node.type === 'zone') setQuick({ x: e.clientX, y: e.clientY })
                  else store.setEditing(node.id)
                }}
                onEdgeDoubleClick={(_, edge) => store.setEditing(edge.id)}
                onPaneClick={(e) => {
                  if (e.detail === 2 && !present) setQuick({ x: e.clientX, y: e.clientY })
                }}
                onPaneContextMenu={(e) => {
                  e.preventDefault()
                  if (!present) setQuick({ x: e.clientX, y: e.clientY })
                }}
                onNodeContextMenu={(e, node) => {
                  // In a text being written, the menu of the browser: spelling, paste.
                  if (e.target instanceof Element && e.target.closest('input, textarea')) return
                  e.preventDefault()
                  if (node.type === 'zone') setQuick({ x: e.clientX, y: e.clientY })
                  else store.select([node.id])
                }}
                deleteKeyCode={present ? null : ['Backspace', 'Delete']}
                multiSelectionKeyCode={['Meta', 'Control']}
                selectionMode={SelectionMode.Full}
                zoomOnDoubleClick={false}
                elevateNodesOnSelect={false}
                // A raised arrow would be drawn across its own label.
                elevateEdgesOnSelect={false}
                snapToGrid={look.snap}
                snapGrid={[8, 8]}
                // Top and bottom ports both send and receive.
                connectionMode={ConnectionMode.Loose}
                // Small enough that the middle of a card is not taken for its upper or lower port.
                connectionRadius={18}
                minZoom={MIN_ZOOM}
                maxZoom={2.5}
                fitView={fitOnOpen}
                fitViewOptions={FIT}
                forceColorMode="light"
              >
                {look.dots && <Background variant={BackgroundVariant.Dots} gap={16} size={1.4} color="#c0cdd8" />}
                {!present && <Controls position="bottom-left" fitViewOptions={{ maxZoom: 1, padding: 48, duration: 200 }} />}
                <GuideLines />
              </ReactFlow>
            </ArrowWays>
          </LitContext>
          </ReplaceContext>
          {!present && <PipelineMenu onAdd={addInView} />}
          <Stages presenting={!!present} />
          {styling && !present && <Appearance onClose={closeStyling} />}
          {following && !present && (
            <div className="follow" role="status">
              {origin && trace ? (
                <span>
                  <strong>{origin.data.label.split('\n')[0] || t('Unnamed')}</strong>{' '}
                  {trace.before.size + trace.after.size ? t('{before} before it · {after} after it', { before: trace.before.size, after: trace.after.size }) : t('is not connected to anything')}
                </span>
              ) : (
                <span>{t('Select a component to see what comes before and after it')}</span>
              )}
              <button type="button" className="icon" aria-label={t('Stop following the data')} title={t('Stop following the data (F)')} onClick={store.toggleFollowing}>
                <X size={15} />
              </button>
            </div>
          )}
          {present && (
            <Presenter
              title={shown ? shown.data.label || shown.data.sub || t('Zone') : name || t('The whole design')}
              step={step}
              steps={zones.length + 1}
              clock={clock.running ? formatClock(clock.left) : null}
              onStep={goBy}
              onExit={stopPresenting}
            />
          )}
          {look.legend && <Legend />}
          {nodes.length === 0 && !present && (
            <div className="empty">
              <h1>{t('Start with where the data comes from')}</h1>
              <p className="with-pointer">{tParts('Press {key} for a source, or right-click anywhere to add a component.', { key: <kbd key="key">1</kbd> })}</p>
              <p className="with-pointer">{t('Point at it and drag from one of its edges to connect the next one.')}</p>
              <p className="with-touch">{tParts('Tap {menu}, above, to add a source.', { menu: <strong key="menu">{t('Pipeline')}</strong> })}</p>
              <p className="with-touch">{t('Tap it and drag from one of its edges to connect the next one.')}</p>
            </div>
          )}
        </div>

        {!present && <PracticePanel tab={tab} setTab={setTab} clock={clock} onDecision={() => setRight(true)} />}
      </main>

      {right && !present && <Splitter side="right" />}
      {right && !present && <Inspector />}

      {quick && (
        <QuickAdd
          key={`${quick.x},${quick.y}`}
          at={quick}
          onClose={closeQuick}
          onPick={(item) => {
            setQuick(null)
            if (quick.replace) replace(quick.replace, item)
            else addAt(item, quick, quick.connect)
          }}
        />
      )}
      {asked && !present && (
        <ReplaceAsk
          key={`${asked.id},${asked.item.label}`}
          asked={asked}
          onClose={closeQuestion}
          onReplace={() => {
            setQuestion(null)
            replace(asked.id, asked.item)
          }}
          onAdd={() => {
            setQuestion(null)
            addAt(asked.item, asked.drop, undefined, true)
          }}
        />
      )}
      {help && (
        <div className="help" role="dialog" aria-label={t('Shortcuts')} tabIndex={0}>
          <h2>{t('Shortcuts')}</h2>
          <dl>
            {SHORTCUTS.map(([k, what]) => (
              <div key={k}>
                <dt>{keys(t(k))}</dt>
                <dd>{keys(t(what))}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {message && (
        <div className="toast" role="alert">
          {message}
        </div>
      )}
    </div>
  )
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  )
}
