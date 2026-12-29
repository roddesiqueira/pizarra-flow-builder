import { useEffect, useLayoutEffect, useRef, useState } from 'react'

type Props = {
  value: string
  editing: boolean
  onStart: () => void
  onDone: (value: string | null) => void
  placeholder: string
  className?: string
  multiline?: boolean
  /** For text of several lines: Enter starts a new one, and the only way out is to keep what is written. */
  lines?: boolean
}

/** Text that turns into a field in place. Enter or leaving the field keeps the text, Escape drops it (with `lines`, see above). */
export function InlineText({ value, editing, onStart, onDone, placeholder, className = '', multiline, lines }: Props) {
  if (editing) return <Field {...{ value, onDone, placeholder, className, multiline, lines }} />
  return (
    <div
      className={`inline ${className} ${value ? '' : 'is-empty'}`}
      onDoubleClick={(e) => {
        e.stopPropagation()
        onStart()
      }}
    >
      {value || placeholder}
    </div>
  )
}

function Field({ value, onDone, placeholder, className, multiline, lines }: Omit<Props, 'editing' | 'onStart'>) {
  const [draft, setDraft] = useState(value)
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const finished = useRef(false)
  const finish = (v: string | null) => {
    if (finished.current) return
    finished.current = true
    onDone(v)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: the field takes the keyboard once, when it appears
  useEffect(() => {
    finished.current = false
    // The canvas keeps a new node hidden until it has measured it, and hidden fields cannot take focus.
    let tries = 0
    let id: ReturnType<typeof setTimeout>
    const grab = () => {
      const el = ref.current
      if (!el) return
      el.focus({ preventScroll: true })
      // A whole text is gone with one key if it is selected; there, one goes on writing at the end.
      if (document.activeElement === el) lines ? el.setSelectionRange(el.value.length, el.value.length) : el.select()
      else if (tries++ < 40) id = setTimeout(grab, 15)
    }
    id = setTimeout(grab)
    return () => clearTimeout(id)
  }, [])
  // Closing or reloading the page does not blur the field, so its text has to be handed over first.
  const keep = useRef(() => {})
  useLayoutEffect(() => {
    keep.current = () => finish(draft)
  })
  useEffect(() => {
    const leave = () => keep.current()
    const events = ['beforeunload', 'pagehide']
    for (const e of events) window.addEventListener(e, leave, true)
    return () => {
      for (const e of events) window.removeEventListener(e, leave, true)
    }
  }, [])
  const Tag = multiline || lines ? 'textarea' : 'input'
  return (
    <Tag
      ref={ref}
      className={`inline-field nodrag nopan nowheel ${className}`}
      value={draft}
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(draft)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Escape') finish(lines ? draft : null)
        if (e.key === 'Enter' && (lines ? e.metaKey || e.ctrlKey : !(multiline && e.shiftKey))) {
          e.preventDefault()
          finish(draft)
        }
      }}
    />
  )
}
