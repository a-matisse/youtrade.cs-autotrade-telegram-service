import {useLayoutEffect, useRef, type ReactNode} from 'react'

export function ChartTooltip({x, y, className, children}: {
  x: number; y: number; className: string; children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const tip = ref.current!
    const host = tip.parentElement!
    const plot = host.querySelector('svg')!
    const chart = host.closest('.portfolio-chart, .profit-chart')!
    const place = () => {
      const box = chart.getBoundingClientRect()
      const area = plot.getBoundingClientRect()
      const origin = host.getBoundingClientRect()
      const left = Math.max(4, box.left)
      const right = Math.min(document.documentElement.clientWidth - 4, box.right)
      tip.style.maxWidth = Math.max(0, right - left) + 'px'
      const anchor = area.left + area.width * x / 100
      const width = tip.offsetWidth
      tip.style.left = Math.max(left, Math.min(right - width, anchor - width / 2)) - origin.left + 'px'
      const above = area.height * y / 100
      const top = above >= area.height / 2 ? Math.min(4, above - tip.offsetHeight - 8)
        : Math.max(above + 8, area.height - tip.offsetHeight - 4)
      tip.style.top = area.top - origin.top - host.clientTop + top + 'px'
    }
    place()
    const observer = new ResizeObserver(place)
    for (const node of [chart, plot, tip]) observer.observe(node)
    return () => observer.disconnect()
  }, [x, y])
  return <div className={className} ref={ref} role="status">{children}</div>
}
