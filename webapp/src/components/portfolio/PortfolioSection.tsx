import {useEffect, type ReactNode} from 'react'
import {useVisibleUpdate} from './updates'
import {useNotifications} from '../ui/notifications'

export function PortfolioSection({title, count, data, scope, loading, error, reload, stale, updatedAt, refreshing, reportError = true, children, actions, footer, className = ''}: {
  title: string
  count?: number
  data: unknown
  scope?: number | null
  loading: boolean
  stale: boolean
  updatedAt: number | null
  refreshing: boolean
  reportError?: boolean
  error: string | null
  reload: () => void
  children: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  className?: string
}) {
  const ref = useVisibleUpdate(data, scope)
  const {error: notifyError} = useNotifications()
  useEffect(() => {
    if (reportError && error && !stale) notifyError(error, `Не удалось загрузить данные: ${title.toLocaleLowerCase('ru')}`)
  }, [error, title, notifyError, reportError, stale])

  return <section ref={ref} aria-busy={refreshing || loading} className={`portfolio-section ${className}`}>
    <div className="portfolio-section-header">
      <h2>{title}{count !== undefined && <> <span className="portfolio-caption-count">{count}</span></>}</h2>
      {actions}
    </div>
    {stale && updatedAt !== null && <div className="portfolio-stale" role="status">
      Данные могут быть устаревшими. Получены {new Date(updatedAt).toLocaleString('ru-RU')}
      <button type="button" disabled={refreshing} className="site-control site-control--quiet site-control--large" onClick={reload}>Обновить</button>
    </div>}
    {loading ? <div className="portfolio-loading" role="status" aria-label="Загружаем данные">
      <div className="site-wait-line" aria-hidden="true"/>
    </div> : error && !stale ? <div className="portfolio-unavailable">
      <p>Данные недоступны</p>
      <button className="site-control site-control--quiet site-control--large" type="button" onClick={reload}>Повторить</button>
    </div> : children}
    {footer}
  </section>
}

export function PortfolioMetrics({values}: {values: [label: string, value: ReactNode][]}) {
  return <dl className="portfolio-metrics">
    {values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>
}
