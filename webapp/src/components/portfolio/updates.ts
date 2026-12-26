import {createContext, useContext, useEffect, useRef} from 'react'
import {usePortfolioPrivacy} from './portfolioPrivacy'

export const Updates = createContext<(section: HTMLElement) => void>(() => {})

// Compare only rendered values. Ignore transient UI, server revisions, and fetch times.
export function useVisibleUpdate(data: unknown, scope: number | null | undefined) {
  const ref = useRef<HTMLElement>(null)
  const changed = useContext(Updates)
  const {hidden} = usePortfolioPrivacy()
  const previous = useRef<{hidden: boolean; text: string; scope: typeof scope} | null>(null)
  useEffect(() => {
    if (!data || !ref.current) {
      previous.current = null
      return
    }
    const fields = ref.current.querySelectorAll(
      '.portfolio-caption-count, .portfolio-note, .portfolio-table tbody, .portfolio-chart-dates, ' +
      '.portfolio-chart-scale, .portfolio-metrics dd, .portfolio-balance-pair .portfolio-amount, ' +
      '.portfolio-valuation-header strong, .portfolio-distribution-legend dd, .portfolio-chart-plot path')
    const text = JSON.stringify(Array.from(fields, field => field.getAttribute('d') ?? field.textContent))
    if (previous.current?.hidden === hidden && previous.current.scope === scope && previous.current.text !== text) changed(ref.current)
    previous.current = {hidden, text, scope}
  }, [data, changed, hidden, scope])
  return ref
}

export function pulse(element: HTMLElement | null) {
  if (element && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    element.animate([{color: 'var(--site-control-focus)'}, {color: getComputedStyle(element).color}], {duration: 280})
}
