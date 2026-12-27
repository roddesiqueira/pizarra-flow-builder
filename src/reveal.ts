import { getViewportForBounds, useReactFlow } from '@xyflow/react'
import { useCallback } from 'react'
import { rectOf } from './model'
import { useBoard } from './store'

export const MIN_ZOOM = 0.15

/** Gives the keyboard to a component when nothing else has it, once the canvas has measured it and made it visible. */
export const focusNode = (id: string) =>
  setTimeout(() => {
    if (document.activeElement !== document.body) return
    document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
  }, 60)

/** Brings what is selected into view when its middle is out of it, such as the copy of a big zone. It never zooms in. */
export function useReveal() {
  const { getViewport, setViewport } = useReactFlow()
  return useCallback(() => {
    const rects = useBoard.getState().nodes.filter((n) => n.selected).map(rectOf)
    const canvas = document.querySelector('.canvas .react-flow')?.getBoundingClientRect()
    if (!rects.length || !canvas) return
    const x = Math.min(...rects.map((r) => r.x))
    const y = Math.min(...rects.map((r) => r.y))
    const width = Math.max(...rects.map((r) => r.x + r.width)) - x
    const height = Math.max(...rects.map((r) => r.y + r.height)) - y
    const { width: w, height: h } = canvas
    const view = getViewport()
    const middle = { x: (x + width / 2) * view.zoom + view.x, y: (y + height / 2) * view.zoom + view.y }
    if (middle.x > 0 && middle.x < w && middle.y > 0 && middle.y < h) return
    void setViewport(getViewportForBounds({ x, y, width, height }, w, h, MIN_ZOOM, view.zoom, '48px'), { duration: 250 })
  }, [getViewport, setViewport])
}
