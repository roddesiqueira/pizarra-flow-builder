import { useEffect } from 'react'

/** Calls back when something outside of what `inside` selects is pressed. */
export function useClickAway(inside: string, onAway: () => void, active = true) {
  useEffect(() => {
    if (!active) return
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest(inside)) onAway()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [inside, onAway, active])
}
