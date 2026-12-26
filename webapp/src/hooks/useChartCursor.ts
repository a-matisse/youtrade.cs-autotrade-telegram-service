import {useEffect, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'

// Both charts use percentages of their SVG viewport. A touch is committed only on release.
export function useChartCursor(positions: number[], dates: (number | string)[], label: string, continuous = false) {
  const svg = useRef<SVGSVGElement>(null)
  const frame = useRef(0)
  const touch = useRef<{x: number; y: number; id: number} | null>(null)
  const [selection, setSelection] = useState<{
    x: number
    index: number | null
    date?: number | string
    positions: number[]
  } | null>(null)
  // A rolling window can move the same observation to a different index.
  // Interpolated positions are meaningful only on the original curve.
  if (selection && selection.positions !== positions) {
    const next = selection.date === undefined ? -1 : dates.indexOf(selection.date)
    setSelection(next < 0 ? null : {x: positions[next], index: next, date: dates[next], positions})
  }
  const last = positions.length - 1
  const clear = () => {
    cancelAnimationFrame(frame.current)
    touch.current = null
    setSelection(null)
  }
  useEffect(() => {
    const outside = (event: Event) => {
      if (!svg.current?.parentElement?.contains(event.target as Node)) clear()
    }
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') clear() }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      cancelAnimationFrame(frame.current)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [])

  function inspect(clientX: number) {
    const bounds = svg.current?.getBoundingClientRect()
    if (!bounds?.width || last < 0) return
    const x = Math.max(positions[0], Math.min(positions[last], (clientX - bounds.left) * 100 / bounds.width))
    let lo = 0, hi = last
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (positions[mid] < x) lo = mid + 1
      else hi = mid
    }
    const index = lo && x - positions[lo - 1] < positions[lo] - x ? lo - 1 : lo
    const snap = !continuous || Math.abs(x - positions[index]) * bounds.width <= 300
    setSelection(snap ? {index, x: positions[index], date: dates[index], positions} : {x, index: null, positions})
  }

  const index = selection?.positions === positions ? selection.index : null
  const insertion = selection && index === null ? positions.findIndex(x => x >= selection.x) : -1
  const handlers = {
    tabIndex: 0, role: 'group', 'aria-label': label + '. Стрелки — выбор, Home и End — границы, Escape — закрыть',
    onKeyDown(event: KeyboardEvent) {
      if (last < 0) return
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? last
        : event.key === 'ArrowLeft' ? Math.max(0, (index ?? (insertion >= 0 ? insertion : last + 1)) - 1)
        : event.key === 'ArrowRight' ? Math.min(last, (index ?? (insertion >= 0 ? insertion - 1 : -1)) + 1) : null
      if (next === null) return
      event.preventDefault()
      cancelAnimationFrame(frame.current)
      setSelection({index: next, x: positions[next], date: dates[next], positions})
    },
    onBlur: clear,
    onPointerMove(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(() => inspect(event.clientX))
    },
    onPointerLeave(event: PointerEvent) { if (event.pointerType !== 'touch') clear() },
    onPointerDown(event: PointerEvent) {
      if (event.pointerType === 'touch') touch.current = {x: event.clientX, y: event.clientY, id: event.pointerId}
    },
    onPointerUp(event: PointerEvent) {
      const start = touch.current
      touch.current = null
      if (start?.id === event.pointerId && Math.hypot(start.x - event.clientX, start.y - event.clientY) < 8)
        inspect(event.clientX)
    },
    onPointerCancel: clear,
  }
  return {handlers, svg, index, x: selection?.positions === positions ? selection.x : null}
}
