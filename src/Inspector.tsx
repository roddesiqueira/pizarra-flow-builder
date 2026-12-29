import { AlignHorizontalSpaceAround, AlignVerticalJustifyCenter, AlignHorizontalJustifyCenter, ArrowLeftRight, ChevronDown, ClipboardPaste, Copy, CopyPlus, Layers, Plus } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { t, tk, tParts } from './i18n'
import { AspectIcon, ICON_CHOICES, KindIcon, ShapeIcon } from './icons'
import { LINES } from './Appearance'
import {
  ASPECT_BY_ID, type AspectDef, type Aspects, ASPECTS, aspectSummary, type BoardEdge, type BoardNode, type FlowMode, TINTS,
  CARD_SHAPES, canReshape, canTurn, colourOf, hasAutoColour, KIND_NAMES, LAYERS, pickedColour, type Tint,
} from './model'
import { keys } from './keys'
import { commonName, namesIn } from './repeat'
import { useReveal } from './reveal'
import { after, layerIn, layerName } from './layers'
import { SHAPE_NAME } from './shapes'
import { useBoard } from './store'
import { suggestionsFor } from './suggest'

const TINT_NAMES: Record<Tint, string> = {
  grey: tk('Grey'), bronze: tk('Bronze'), silver: tk('Silver'), gold: tk('Gold'), amber: tk('Amber'), green: tk('Green'), blue: tk('Blue'), pink: tk('Pink'), violet: tk('Violet'),
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}

function IconField({ node }: { node: BoardNode }) {
  const { patchNode } = useBoard.getState()
  const { kind, icon } = node.data
  return (
    <details className="icon-field">
      <summary>
        <KindIcon kind={kind} icon={icon} size={18} />
        <span>{t('Icon')}</span>
        <ChevronDown size={14} className="chevron" aria-hidden />
      </summary>
      <div className="icon-grid" role="group" aria-label={t('Icon')}>
        <button type="button" title={t('Default')} aria-label={t('Default')} aria-pressed={!icon} onClick={() => patchNode(node.id, { icon: '' })}>
          <KindIcon kind={kind} size={18} />
        </button>
        {ICON_CHOICES.map(([name, label]) => (
          <button
            key={name}
            type="button"
            title={t(label)}
            aria-label={t(label)}
            aria-pressed={icon === name}
            onClick={() => patchNode(node.id, { icon: name })}
          >
            <KindIcon kind={kind} icon={name} size={18} />
          </button>
        ))}
      </div>
    </details>
  )
}

/** How a component is drawn. Changing it keeps all that is written in it. */
function ShapeField({ nodes }: { nodes: BoardNode[] }) {
  const cards = nodes.filter((n) => canReshape(n.data))
  if (!cards.length) return null
  return (
    <div className="field" role="group" aria-label={t('Shape')}>
      <span>{t('Shape')}</span>
      <div className="segmented is-shapes">
        {CARD_SHAPES.map((s) => (
          <button key={s} type="button" title={t(SHAPE_NAME[s])} aria-pressed={cards.every((n) => n.type === s)} onClick={() => useBoard.getState().setShape(cards.map((n) => n.id), s)}>
            <ShapeIcon shape={s} size={14} /> <span>{t(SHAPE_NAME[s])}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function ColourField({ nodes }: { nodes: BoardNode[] }) {
  const { setColour, setLook } = useBoard.getState()
  const colours = useBoard((s) => s.look.colours)
  const cards = nodes.filter((n) => hasAutoColour(n.data))
  const all = (colour: Tint | '', of = nodes) => of.every((n) => pickedColour(n.data) === colour)
  const pick = (colour: Tint | '') => setColour(nodes.map((n) => n.id), colour)
  return (
    <div className="field" role="group" aria-label={t('Colour')}>
      <span>{t('Colour')}</span>
      <div className="tints">
        {cards.length > 0 && (
          <button
            type="button"
            className={`auto ${nodes.length === 1 ? colourOf({ ...nodes[0]!.data, colour: '' }) : ''}`}
            title={t('The colour of its type')}
            aria-pressed={all('', cards)}
            onClick={() => pick('')}
          >
            {t('Auto')}
          </button>
        )}
        {TINTS.map((tint) => (
          <button key={tint} type="button" className={`tint-${tint}`} title={t(TINT_NAMES[tint])} aria-label={t(TINT_NAMES[tint])} aria-pressed={all(tint)} onClick={() => pick(tint)} />
        ))}
      </div>
      {colours !== 'kind' && (
        <p className="hint">
          {colours === 'grey' ? t('The board is drawn in grey.') : t('The board shows only the layers.')}{' '}
          <button type="button" className="link" onClick={(e) => { keepFocus(e); setLook({ colours: 'kind' }) }}>{t('Show colours')}</button>
        </p>
      )}
    </div>
  )
}

/** For a table of a layer: the one that comes after it, and how the tables of each layer end their names. */
function LayerField({ node }: { node: BoardNode }) {
  const naming = useBoard((s) => s.naming)
  const { addNextLayer, setNaming } = useBoard.getState()
  const reveal = useReveal()
  const layer = layerIn(node.data, naming)
  if (!layer) return null
  const next = after(layer)
  return (
    <div className="field" role="group" aria-label={t('Layers')}>
      <span>{t('Layers')}</span>
      {next && (
        <div className="chips">
          <button type="button" title={t('Add its {layer} table (L)', { layer: layerName(next) })} onClick={() => { if (addNextLayer(node.id)) reveal() }}>
            <Layers size={13} /> {t('Add its {layer} table', { layer: layerName(next) })}
          </button>
        </div>
      )}
      <div className="endings">
        {LAYERS.map((l) => (
          <label key={l}>
            <small>{layerName(l)}</small>
            <input
              className="mono"
              spellCheck={false}
              value={naming[l]}
              aria-label={t('How the names of {layer} tables end', { layer: layerName(l) })}
              onChange={(e) => setNaming({ [l]: e.target.value.replace(/\s+/g, '').slice(0, 24) })}
            />
          </label>
        ))}
      </div>
      <small className="hint">{t('How the tables of each layer end their names on this board.')}</small>
    </div>
  )
}

function NodeFields({ node }: { node: BoardNode }) {
  const { patchNode, toggleZonesCarry } = useBoard.getState()
  const zonesCarry = useBoard((s) => s.zonesCarry)
  const { data, id } = node
  const { kind } = data
  const isText = kind === 'zone' || kind === 'note'
  // It stays so when its last line break goes, or the field would lose the keyboard while writing.
  const hadLines = useRef(false)
  hadLines.current ||= data.label.includes('\n')
  // Something that was a table may still have its columns.
  const hadColumns = useRef(false)
  hadColumns.current ||= !!data.columns
  return (
    <div className="fields">
      <ShapeField nodes={[node]} />
      <Field label={kind === 'note' ? t('Text') : kind === 'zone' ? t('Title') : t('Name')}>
        {kind === 'note' || node.type === 'box' || hadLines.current ? (
          <textarea rows={3} value={data.label} onChange={(e) => patchNode(id, { label: e.target.value }, 'label')} />
        ) : (
          <input value={data.label} onChange={(e) => patchNode(id, { label: e.target.value }, 'label')} />
        )}
      </Field>
      {kind !== 'note' && (
        <Field label={kind === 'zone' ? t('Tag') : t('Detail')}>
          <input
            value={data.sub}
            placeholder={kind === 'zone' ? t('Zone') : t('e.g. technology, volume, owner')}
            onChange={(e) => patchNode(id, { sub: e.target.value }, 'sub')}
          />
        </Field>
      )}
      {kind !== 'note' && (
        <Field label={t('Description')}>
          <textarea className="grows" rows={3} value={data.text} onChange={(e) => patchNode(id, { text: e.target.value }, 'text')} />
        </Field>
      )}
      {!isText && <IconField node={node} />}
      {(data.sub || data.text) && kind !== 'note' && !(kind === 'zone' && !data.text) && <Hidden of="details" />}
      {kind === 'zone' && (
        <label className="check">
          <input type="checkbox" checked={zonesCarry} onChange={toggleZonesCarry} />
          <span>
            {t('Move what is inside together with the zone')}
            <small>{t('Applies to every zone.')}</small>
          </span>
        </label>
      )}
      {(kind === 'source' || kind === 'storage' || hadColumns.current) && (
        <Field label={t('Columns, one per line')}>
          <textarea
            className="mono"
            rows={4}
            spellCheck={false}
            value={data.columns}
            placeholder={'order_id bigint pk\ncustomer_id bigint fk\nupdated_at timestamp'}
            onChange={(e) => patchNode(id, { columns: e.target.value }, 'columns')}
          />
        </Field>
      )}
      {data.columns && <Hidden of="columns" />}
      <LayerField node={node} />
      <ColourField nodes={[node]} />
    </div>
  )
}

const MODES: { id: FlowMode; label: string }[] = [
  { id: 'batch', label: tk('Batch') },
  { id: 'stream', label: tk('Stream') },
  { id: 'control', label: tk('Control') },
]

/** The type and the line of one arrow or of several. With several that differ, nothing is marked until one is picked. */
function ArrowFields({ edges, among = false }: { edges: BoardEdge[]; among?: boolean }) {
  const { patchEdges } = useBoard.getState()
  const ids = edges.map((e) => e.id)
  // Selected along with components, it has to be said what this is about.
  const of = among ? ` (${edges.length === 1 ? t('1 arrow') : t('{n} arrows', { n: edges.length })})` : ''
  return (
    <>
      <div className="field" role="group" aria-label={t('Type of flow')}>
        <span>{t('Type of flow')}{of}</span>
        <div className="segmented">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={edges.every((e) => (e.data?.mode ?? 'batch') === m.id)} onClick={() => patchEdges(ids, { mode: m.id })}>
              {t(m.label)}
            </button>
          ))}
        </div>
      </div>
      <div className="field" role="group" aria-label={t('Line')}>
        <span>{t('Line')}{of}</span>
        <div className="segmented">
          {LINES.map((l) => (
            <button key={l.id} type="button" aria-pressed={edges.every((e) => (e.data?.line ?? 'elbow') === l.id)} onClick={() => patchEdges(ids, { line: l.id })}>
              {t(l.label)}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}

function EdgeFields({ edge }: { edge: BoardEdge }) {
  const { patchEdge, setLines, turnEdge } = useBoard.getState()
  const turns = useBoard((s) => canTurn(edge, s.edges))
  const line = edge.data?.line ?? 'elbow'
  const mixed = useBoard((s) => s.edges.some((e) => e.data?.line !== line))
  return (
    <div className="fields">
      <Field label={t('Label')}>
        <input
          value={edge.data?.label ?? ''}
          placeholder={t('e.g. 80k events/s')}
          onChange={(e) => patchEdge(edge.id, { label: e.target.value }, 'label')}
        />
      </Field>
      <button
        type="button"
        className="turn"
        disabled={!turns}
        title={turns ? undefined : t('There is already an arrow the other way')}
        onClick={() => turnEdge(edge.id)}
      >
        <ArrowLeftRight size={14} aria-hidden /> {t('Reverse direction')}
      </button>
      <ArrowFields edges={[edge]} />
      {mixed && (
        <button type="button" className="all-lines" onClick={() => setLines(line)}>
          {line === 'elbow' ? t('Use right angles for all arrows') : t('Make all arrows curved')}
        </button>
      )}
    </div>
  )
}

function AspectRow({ def, target, aspects }: { def: AspectDef; target: string | null; aspects: Aspects }) {
  const open = useBoard((s) => s.openAspect === def.id)
  const { setOpenAspect, setAspect } = useBoard.getState()
  const value = aspects[def.id] ?? { picks: [], note: '' }
  const summary = aspectSummary(aspects[def.id])
  const custom = value.picks.filter((p) => !def.options.includes(p))
  return (
    <li className={`aspect ${open ? 'is-open' : ''} ${summary ? 'is-set' : ''}`}>
      <button type="button" className="aspect-head" aria-expanded={open} onClick={() => setOpenAspect(open ? null : def.id)}>
        <span className="aspect-icon">
          <AspectIcon id={def.id} size={16} />
        </span>
        <span className="aspect-name">
          {t(def.label)}
          {summary && !open && <em>{summary}</em>}
        </span>
        <ChevronDown size={14} className="chevron" aria-hidden />
      </button>
      {open && (
        <div className="aspect-body">
          <p>{t(def.question)}</p>
          <div className="chips">
            {[...def.options, ...custom].map((o) => {
              const on = value.picks.includes(o)
              return (
                <button
                  key={o}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setAspect(target, def.id, {
                      ...value,
                      picks: on ? value.picks.filter((p) => p !== o) : [...value.picks, o],
                    })
                  }
                >
                  {t(o)}
                </button>
              )
            })}
          </div>
          <input
            value={value.note}
            aria-label={t('{decision}: your own words', { decision: t(def.label) })}
            placeholder={t('In your own words')}
            onChange={(e) => setAspect(target, def.id, { ...value, note: e.target.value }, 'note')}
          />
        </div>
      )}
    </li>
  )
}

/** What is usual for a piece like this one, to write down with one click. */
function Suggested({ own, nodes, edges }: { own: BoardNode | BoardEdge; nodes: BoardNode[]; edges: BoardEdge[] }) {
  const naming = useBoard((s) => s.naming)
  const suggested = suggestionsFor(own, nodes, edges, naming)
  if (!suggested) return null
  const { addPicks } = useBoard.getState()
  return (
    <div className="suggested" role="group" aria-label={t('Suggested')}>
      <p>
        <strong>{t('Suggested')}</strong> {t('Usual for {what}.', { what: t(suggested.what) })}
        {suggested.items.length > 1 && (
          <button type="button" className="link" onClick={(e) => { keepFocus(e); addPicks(own.id, suggested.items) }}>
            {t('Add all')}
          </button>
        )}
      </p>
      <div className="chips">
        {suggested.items.map((s) => (
          <button key={`${s.aspect}:${s.option}`} type="button" onClick={(e) => { keepFocus(e); addPicks(own.id, [s]) }}>
            <Plus size={12} aria-hidden /> {t(ASPECT_BY_ID[s.aspect].label)}: {t(s.option)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Decisions go from one piece to others without writing them again. */
function CopyDecisions({ from, onto }: { from?: BoardNode | BoardEdge; onto: string[] }) {
  const copied = useBoard((s) => s.copiedAspects)
  const { copyAspects, pasteAspects } = useBoard.getState()
  const has = !!from && Object.keys(from.data?.aspects ?? {}).length > 0
  return (
    <div className="copy-decisions">
      {from && (
        <button type="button" className="icon" disabled={!has} aria-label={t('Copy the decisions')} title={keys(t('Copy the decisions (⌥⌘C)'))} onClick={() => copyAspects(from.id)}>
          <Copy size={14} />
        </button>
      )}
      <button type="button" className="icon" disabled={!copied} aria-label={t('Paste the copied decisions')} title={keys(t('Paste the copied decisions (⌥⌘V)'))} onClick={() => pasteAspects(onto)}>
        <ClipboardPaste size={14} />
      </button>
    </div>
  )
}

/** For a button that goes away when pressed: the keyboard stays in the panel. */
const keepFocus = (e: { currentTarget: Element }) => e.currentTarget.closest<HTMLElement>('.inspector')?.focus({ preventScroll: true })

/** Said next to a field whose content the board is not showing. */
function Hidden({ of }: { of: 'decisions' | 'columns' | 'details' }) {
  if (useBoard((s) => s.look[of])) return null
  return (
    <p className="hint">
      {t('Hidden on the board.')}{' '}
      <button type="button" className="link" onClick={(e) => { keepFocus(e); useBoard.getState().setLook({ [of]: true }) }}>
        {of === 'decisions' ? t('Show decisions') : of === 'columns' ? t('Show columns') : t('Show details')}
      </button>
    </p>
  )
}

/** Boards from before could decide things for the whole design. A zone does that now, and it is drawn. */
function Leftover() {
  const aspects = useBoard((s) => s.aspects)
  // One that is emptied stays until something is selected: it may be about to get another answer.
  const [listed] = useState(() => new Set(ASPECTS.filter((a) => aspects[a.id]).map((a) => a.id)))
  const shown = ASPECTS.filter((a) => aspects[a.id] || listed.has(a.id))
  if (!shown.length) return null
  return (
    <section className="aspects">
      <h3>{t('From an older version')}</h3>
      <p className="hint">{t('These decisions belong to the whole design and are not drawn. Write them on a zone to see them on the board.')}</p>
      <ul>
        {shown.map((a) => (
          <AspectRow key={a.id} def={a} target={null} aspects={aspects} />
        ))}
      </ul>
    </section>
  )
}

function LineUp({ selected }: { selected: number }) {
  const { align } = useBoard.getState()
  return (
    <div className="field" role="group" aria-label={t('Line up')}>
      <span>{t('Line up')}</span>
      <div className="chips">
        <button type="button" onClick={() => align('row')}>
          <AlignVerticalJustifyCenter size={13} /> {t('Row')}
        </button>
        <button type="button" onClick={() => align('column')}>
          <AlignHorizontalJustifyCenter size={13} /> {t('Column')}
        </button>
        <button type="button" disabled={selected < 3} onClick={() => align('spread')}>
          <AlignHorizontalSpaceAround size={13} /> {t('Even gaps')}
        </button>
      </div>
    </div>
  )
}

/** The same pipeline for another table: the selection again, about another name. */
function RepeatField({ nodes }: { nodes: BoardNode[] }) {
  const naming = useBoard((s) => s.naming)
  const [from, setFrom] = useState(() => commonName(nodes, naming))
  const [to, setTo] = useState('')
  const reveal = useReveal()
  const names = namesIn(to).filter((n) => n.toLowerCase() !== from.trim().toLowerCase())
  const ready = !!from.trim() && names.length > 0
  const repeat = () => {
    if (ready && useBoard.getState().repeatFor(from, names)) reveal()
  }
  return (
    <div className="field repeat" role="group" aria-label={t('Repeat for other names')}>
      <span>{t('Repeat for other names')}</span>
      <div className="repeat-names">
        <input className="mono" spellCheck={false} value={from} aria-label={t('The name to replace')} placeholder="orders" onChange={(e) => setFrom(e.target.value)} />
        <span aria-hidden>→</span>
        <input
          className="mono"
          spellCheck={false}
          value={to}
          aria-label={t('The new names, separated by commas')}
          placeholder="customers, products"
          onChange={(e) => setTo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') repeat()
          }}
        />
      </div>
      <div className="chips">
        <button type="button" disabled={!ready} onClick={repeat}>
          <CopyPlus size={13} /> {names.length > 1 ? t('Add {n} copies', { n: names.length }) : t('Add a copy')}
        </button>
      </div>
      <small className="hint">{t('A copy of the selection for each name, below it, with the name replaced in names, descriptions, columns and labels.')}</small>
    </div>
  )
}

export function Inspector() {
  const nodes = useBoard((s) => s.nodes)
  const edges = useBoard((s) => s.edges)
  const boardId = useBoard((s) => s.boardId)
  const picked = nodes.filter((n) => n.selected)
  const pickedEdges = edges.filter((e) => e.selected)
  const node = picked.length === 1 && pickedEdges.length === 0 ? picked[0]! : null
  const edge = picked.length === 0 && pickedEdges.length === 1 ? pickedEdges[0]! : null
  const count = picked.length + pickedEdges.length
  const asked = useBoard((s) => s.asked)
  const copied = useBoard((s) => !!s.copiedAspects)
  const { setAsked } = useBoard.getState()
  useEffect(() => {
    if (count) setAsked(null)
  }, [count, setAsked])

  const own = node && node.data.kind !== 'note' ? node : edge
  const nameOf = (id: string) => nodes.find((n) => n.id === id)?.data.label || t('Unnamed')

  let kicker = t('Nothing selected')
  let title = t('Settings')
  if (node) {
    kicker = t(KIND_NAMES[node.data.kind])
    title = node.data.label.split('\n')[0] || t('Unnamed')
  } else if (edge) {
    kicker = t('Connection')
    title = `${nameOf(edge.source)} → ${nameOf(edge.target)}`
  } else if (count > 1) {
    kicker = t('Selection')
    title = picked.length ? t('{n} items', { n: count }) : t('{n} arrows', { n: count })
  }

  return (
    <aside className="inspector" aria-label={t('Details')} tabIndex={-1}>
      <header>
        <span>{kicker}</span>
        <h2>{title}</h2>
      </header>
      <div className="scroll">
        {node && <NodeFields key={node.id} node={node} />}
        {!node && picked.length > 0 && (
          <div className="fields">
            <ShapeField nodes={picked} />
            <ColourField nodes={picked} />
            {picked.length > 1 && <LineUp selected={picked.length} />}
            {picked.length > 1 && <RepeatField key={picked.map((n) => n.id).join(' ')} nodes={picked} />}
            {pickedEdges.length > 0 && <ArrowFields edges={pickedEdges} among />}
          </div>
        )}
        {!picked.length && pickedEdges.length > 1 && (
          <div className="fields">
            <ArrowFields edges={pickedEdges} />
          </div>
        )}
        {edge && <EdgeFields key={edge.id} edge={edge} />}
        {own && (
          <section className="aspects">
            <h3>
              {t('Decisions')}
              <CopyDecisions from={own} onto={[own.id]} />
            </h3>
            <p className="hint">
              {own === edge ? t('For this arrow.') : own.type === 'zone' ? t('For everything inside this zone.') : t('For this component.')}
            </p>
            <Hidden of="decisions" />
            <Suggested own={own} nodes={nodes} edges={edges} />
            <ul>
              {ASPECTS.map((a) => <AspectRow key={a.id} def={a} target={own.id} aspects={own.data?.aspects ?? {}} />)}
            </ul>
          </section>
        )}
        {count > 1 && copied && (
          <section className="aspects">
            <h3>
              {t('Decisions')}
              <CopyDecisions onto={[...picked, ...pickedEdges].map((x) => x.id)} />
            </h3>
            <p className="hint">{t('The copied decisions can be pasted on everything selected.')}</p>
          </section>
        )}
        {count === 0 && (
          <>
            <p className="hint pick">
              {asked
                ? tParts('Select a component, an arrow or a zone to write down {decision}.', { decision: <strong key="decision">{t(ASPECT_BY_ID[asked].label)}</strong> })
                : t('Select a component, an arrow or a zone to see its own settings and decisions.')}
            </p>
            <Leftover key={boardId} />
          </>
        )}
      </div>
    </aside>
  )
}
