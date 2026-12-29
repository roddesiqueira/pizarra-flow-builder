import { Handle, type NodeProps, NodeResizer, NodeToolbar, Position, useUpdateNodeInternals } from '@xyflow/react'
import { AlignLeft, Copy, KeyRound, Layers, Replace, Trash2 } from 'lucide-react'
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useClickAway } from './clickAway'
import { t, tk } from './i18n'
import { AspectIcon, KindIcon, ShapeIcon } from './icons'
import { InlineText } from './InlineText'
import { type Aspects, ASPECTS, aspectSummary, type BoardNode, CARD_SHAPES, type CardShape, drawnColour, hasAspect, type Kind, parseColumns } from './model'
import { keys } from './keys'
import { after, layerIn, layerName } from './layers'
import { ReplaceContext } from './replace'
import { focusNode, useReveal } from './reveal'
import { SHAPE_NAME } from './shapes'
import { useBoard } from './store'

type P = NodeProps<BoardNode>

/** Shown on a wide card that has no detail of its own. */
const KIND_NAME: Partial<Record<Kind, string>> = { source: tk('Source'), storage: tk('Storage') }

function useLabel(id: string, label: string) {
  const editing = useBoard((s) => s.editing === id)
  const { setEditing, patchNode } = useBoard.getState()
  return {
    value: label,
    editing,
    onStart: () => setEditing(id),
    onDone: (v: string | null) => {
      if (useBoard.getState().editing === id) setEditing(null)
      if (v !== null && v.trim() !== label) patchNode(id, { label: v.trim() })
    },
  }
}

/** What tells that the description of a node is being written, and not its name. */
const textOf = (id: string) => `${id}:text`

/** The description of a component or a zone. It only takes room once there is something in it. */
function Description({ id, text, className = 'node-text' }: { id: string; text: string; className?: string }) {
  const editing = useBoard((s) => s.editing === textOf(id))
  const shown = useBoard((s) => s.look.details) && !!text.trim()
  const { setEditing, patchNode } = useBoard.getState()
  if (!editing && !shown) return null
  return (
    <InlineText
      value={text}
      editing={editing}
      lines
      placeholder={t('Description')}
      className={className}
      onStart={() => setEditing(textOf(id))}
      onDone={(v) => {
        if (useBoard.getState().editing === textOf(id)) setEditing(null)
        const next = v?.trimEnd()
        if (next !== undefined && next !== text.trimEnd()) patchNode(id, { text: next })
      }}
    />
  )
}

/** Changes how a component is drawn. What is written in it stays. */
function ShapeMenu({ id, shape }: { id: string; shape: CardShape }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  useClickAway('.shape-menu', useCallback(() => setOpen(false), []), open)
  const pick = (to: CardShape) => {
    setOpen(false)
    if (to === shape) return button.current?.focus({ preventScroll: true })
    useBoard.getState().setShape([id], to)
    // These buttons go away with the old shape: the keyboard stays on the component, once it has been measured.
    focusNode(id)
  }
  return (
    <div
      className="shape-menu"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        e.stopPropagation()
        setOpen(false)
        button.current?.focus({ preventScroll: true })
      }}
    >
      <button ref={button} type="button" title={t('Change the shape')} aria-label={t('Change the shape')} aria-expanded={open} onClick={() => setOpen(!open)}>
        <ShapeIcon shape={shape} size={15} />
      </button>
      {open && (
        <div role="group" aria-label={t('Shape')}>
          {CARD_SHAPES.map((s) => (
            <button key={s} type="button" aria-pressed={s === shape} onClick={() => pick(s)}>
              <ShapeIcon shape={s} size={15} /> {t(SHAPE_NAME[s])}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Tools({ id, selected, shape }: { id?: string; selected: boolean; shape?: CardShape }) {
  const single = useBoard((s) => selected && s.nodes.filter((n) => n.selected).length === 1)
  const { duplicate, removeSelected, addNextLayer } = useBoard.getState()
  const reveal = useReveal()
  const next = useBoard((s) => {
    const node = single && id ? s.nodes.find((n) => n.id === id) : undefined
    return node ? after(layerIn(node.data, s.naming)) : null
  })
  const openReplace = useContext(ReplaceContext)
  // By default it goes just above its node, and zones are so far back that the canvas would take the clicks.
  return (
    <NodeToolbar isVisible={single} position={Position.Top} offset={18} className="node-tools" style={{ zIndex: 5 }}>
      {id && shape && <ShapeMenu id={id} shape={shape} />}
      {id && shape && (
        <button type="button" title={t('Replace with another component (R)')} aria-label={t('Replace with another component')} onClick={() => openReplace(id)}>
          <Replace size={15} />
        </button>
      )}
      {id && next && (
        <button
          type="button"
          title={t('Add its {layer} table (L)', { layer: layerName(next) })}
          aria-label={t('Add its {layer} table', { layer: layerName(next) })}
          onClick={() => { if (addNextLayer(id)) reveal() }}
        >
          <Layers size={15} />
        </button>
      )}
      {id && (
        <button type="button" title={t('Write a description')} aria-label={t('Write a description')} onClick={() => useBoard.getState().setEditing(textOf(id))}>
          <AlignLeft size={15} />
        </button>
      )}
      <button type="button" title={keys(t('Duplicate (⌘D)'))} aria-label={t('Duplicate')} onClick={() => { duplicate(); reveal() }}>
        <Copy size={15} />
      </button>
      <button type="button" className="danger" title={keys(t('Delete (⌫)'))} aria-label={t('Delete')} onClick={removeSelected}>
        <Trash2 size={15} />
      </button>
    </NodeToolbar>
  )
}

/** Arrows arrive at the left and leave from the right, unless they are turned around; at the top and at the bottom they do both. It shows when it has an arrow or the pointer is over the component. */
function Port({ id, side }: { id: string; side: Position }) {
  const used = useBoard((s) =>
    s.edges.some((e) => (e.source === id && e.sourceHandle === side) || (e.target === id && e.targetHandle === side)),
  )
  const reached = useBoard((s) => s.edges.some((e) => e.target === id && e.targetHandle === side))
  const upright = side === Position.Top || side === Position.Bottom
  return (
    <Handle
      // All alike for the library, or it would not find where a turned arrow leaves from. App.tsx turns what is drawn from the left.
      type="source"
      id={side}
      position={side}
      className={`${upright ? 'upright' : ''} ${used ? 'is-used' : ''} ${reached ? 'is-reached' : ''}`}
    />
  )
}

const SidePorts = ({ id }: { id: string }) => (
  <>
    <Port id={id} side={Position.Left} />
    <Port id={id} side={Position.Right} />
  </>
)

export function Decisions({ aspects }: { aspects: Aspects }) {
  const show = useBoard((s) => s.look.decisions)
  const set = ASPECTS.filter((a) => hasAspect(aspects[a.id]))
  if (!show || !set.length) return null
  return (
    <ul className="decisions">
      {set.map((a) => (
        <li key={a.id} title={t(a.label)}>
          <AspectIcon id={a.id} size={12} label={t(a.label)} />
          <span>{aspectSummary(aspects[a.id])}</span>
        </li>
      ))}
    </ul>
  )
}

function Resizer({ id, selected, min }: { id: string; selected: boolean; min: [number, number] }) {
  const { beginGesture, endGesture } = useBoard.getState()
  return (
    <NodeResizer
      isVisible={selected}
      minWidth={min[0]}
      minHeight={min[1]}
      onResizeStart={() => beginGesture('resize', [id])}
      onResizeEnd={endGesture}
    />
  )
}

/** The columns of a table, one per row. */
function Columns({ of }: { of: string }) {
  const show = useBoard((s) => s.look.columns)
  const columns = useMemo(() => (show ? parseColumns(of) : []), [of, show])
  if (!columns.length) return null
  return (
    <table className="columns">
      <tbody>
        {columns.map((c, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two columns can be written the same, and their order is what tells them apart
          <tr key={i}>
            <td className="col-key">{c.key && <KeyRound size={9} aria-hidden />}{c.key}</td>
            <td className="col-name">{c.name}</td>
            <td className="col-type">{c.type}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** A name with line breaks comes from a box: they are kept when it is changed in another shape. */
const broken = (label: string) => label.includes('\n')

function WideNode({ id, data, selected }: P) {
  const label = useLabel(id, data.label)
  const { details, colours } = useBoard((s) => s.look)
  const kind = KIND_NAME[data.kind]
  const sub = data.sub || (kind && t(kind))
  return (
    <div className={`wide ${drawnColour(data, colours)} ${selected ? 'is-selected' : ''}`}>
      <Tools id={id} selected={selected} shape="wide" />
      <div className="wide-head">
        <div className="wide-strip">
          <KindIcon kind={data.kind} icon={data.icon} size={20} />
        </div>
        <div className="wide-body">
          <InlineText {...label} placeholder={t('Name')} className="wide-label" multiline={broken(data.label)} />
          {details && sub && <div className="wide-sub">{sub}</div>}
        </div>
        <SidePorts id={id} />
      </div>
      <Description id={id} text={data.text} />
      <Columns of={data.columns} />
      <Decisions aspects={data.aspects} />
      <Port id={id} side={Position.Top} />
      <Port id={id} side={Position.Bottom} />
    </div>
  )
}

function TileNode({ id, data, selected }: P) {
  const label = useLabel(id, data.label)
  const { details, colours } = useBoard((s) => s.look)
  return (
    <div className={`tile ${drawnColour(data, colours)} ${selected ? 'is-selected' : ''}`}>
      <Tools id={id} selected={selected} shape="tile" />
      <div className="tile-head">
        <KindIcon kind={data.kind} icon={data.icon} size={30} />
        <SidePorts id={id} />
      </div>
      <div className="tile-body">
        <InlineText {...label} placeholder={t('Name')} className="tile-label" multiline={broken(data.label)} />
        {details && data.sub && <div className="tile-sub">{data.sub}</div>}
      </div>
      <Description id={id} text={data.text} />
      <Columns of={data.columns} />
      <Decisions aspects={data.aspects} />
      <Port id={id} side={Position.Top} />
      <Port id={id} side={Position.Bottom} />
    </div>
  )
}

function BoxNode({ id, data, selected, height = 0 }: P) {
  const label = useLabel(id, data.label)
  const { decisions, details, colours } = useBoard((s) => s.look)
  const remeasure = useUpdateNodeInternals()
  // The decisions hang outside the box, so its size does not tell that the lower port has moved.
  useEffect(() => remeasure(id), [id, data.aspects, decisions, remeasure])
  const content = useRef<HTMLDivElement>(null)
  const [needed, setNeeded] = useState(40)
  const writing = useBoard((s) => s.editing === id || s.editing === textOf(id))
  // As tall as what is written in it needs. While writing it is only drawn taller, so undoing the text undoes that too.
  useLayoutEffect(() => {
    const el = content.current!
    const fit = () => {
      const fits = el.offsetHeight + 18
      setNeeded(Math.max(40, fits))
      if (!writing && height && el.offsetHeight && height < fits) useBoard.getState().growTo(id, fits)
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [id, height, writing])
  return (
    <div className={`box ${drawnColour(data, colours)} ${selected ? 'is-selected' : ''}`}>
      <Resizer id={id} selected={selected} min={[60, needed]} />
      <Tools id={id} selected={selected} shape="box" />
      <div ref={content}>
        {(data.kind !== 'box' || data.icon) && (
          <div className="box-icon">
            <KindIcon kind={data.kind} icon={data.icon} size={18} />
          </div>
        )}
        <InlineText {...label} placeholder={t('Text')} className="box-label" multiline />
        {details && data.sub && <div className="tile-sub">{data.sub}</div>}
        <Description id={id} text={data.text} />
        <Columns of={data.columns} />
      </div>
      <SidePorts id={id} />
      <Port id={id} side={Position.Top} />
      <div className="box-decisions">
        <Decisions aspects={data.aspects} />
        <Port id={id} side={Position.Bottom} />
      </div>
    </div>
  )
}

function NoteNode({ id, data, selected, width = 0, height = 0 }: P) {
  const label = useLabel(id, data.label)
  const colours = useBoard((s) => s.look.colours)
  const root = useRef<HTMLDivElement>(null)
  const [needed, setNeeded] = useState(40)
  // A note is as tall as its text needs, so nothing written in it is ever hidden.
  useLayoutEffect(() => {
    const text = root.current?.querySelector<HTMLElement>('.note-label:not(textarea)')
    if (!text) return
    text.style.minHeight = '0'
    const fits = text.offsetHeight + 22
    text.style.minHeight = ''
    setNeeded(fits)
    if (height && height < fits) useBoard.getState().growTo(id, fits)
  }, [id, data.label, label.editing, width, height])
  return (
    <div ref={root} className={`note ${drawnColour(data, colours)} ${selected ? 'is-selected' : ''}`}>
      <Resizer id={id} selected={selected} min={[80, needed]} />
      <Tools selected={selected} />
      <InlineText {...label} placeholder={t('Double-click to write')} className="note-label" lines />
      <SidePorts id={id} />
      <Port id={id} side={Position.Top} />
      <Port id={id} side={Position.Bottom} />
    </div>
  )
}

function ZoneNode({ id, data, selected }: P) {
  const label = useLabel(id, data.label)
  const colours = useBoard((s) => s.look.colours)
  return (
    <div className={`zone ${drawnColour(data, colours)} ${selected ? 'is-selected' : ''}`}>
      <Resizer id={id} selected={selected} min={[140, 100]} />
      <Tools id={id} selected={selected} />
      {/* A zone is held by its upper band and its edge. The rest of it lets the pointer through, so dragging there moves the board. */}
      <div
        className="zone-grip"
        title={t('Drag here to move the zone')}
        onDoubleClick={(e) => {
          e.stopPropagation()
          label.onStart()
        }}
      />
      {data.sub && <span className="zone-tag">{data.sub}</span>}
      <InlineText {...label} placeholder={t('Double-click to name')} className="zone-label" />
      <Description id={id} text={data.text} className="zone-text" />
      <Decisions aspects={data.aspects} />
    </div>
  )
}

export const nodeTypes = { wide: WideNode, tile: TileNode, box: BoxNode, note: NoteNode, zone: ZoneNode }
