import {useCallback, useMemo} from 'react'
import {portfolioApi} from '../../api/portfolio'
import type {PortfolioHistory} from '../../api/portfolioTypes'
import {formatTime} from './format'
import {PortfolioAmount} from './PortfolioAmount'
import {PortfolioSection} from './PortfolioSection'
import {usePortfolioData} from './usePortfolioData'
import {useChartCursor} from '../../hooks/useChartCursor'
import {ChartTooltip} from '../ui/ChartTooltip'
import {prepareHistory, pointOnCurve, secondsInDay, secondsInSixHours} from './historyCurve'

function CapitalLine({history, interval}: {history: PortfolioHistory; interval: number | null}) {
  const chart = useMemo(() => prepareHistory(history, interval), [history, interval])
  const cursor = useChartCursor(chart?.positions ?? [], chart?.dates ?? [], 'История капитала', true)
  if (!chart) return <p className="portfolio-history-empty">Истории капитала пока нет</p>

  const {from, until, min, max, lastPoint, curve} = chart
  const sample = cursor.index === null ? null : chart.targets[cursor.index]
  const point = sample ?? (cursor.x === null ? null : curve ? pointOnCurve(curve.segments, cursor.x) : lastPoint)
  const value = sample?.value ?? (point ? chart.valueAt(point.y) : null)
  const time = sample?.snapshotAt ?? (point ? chart.timeAt(point.x) : from)

  return <div className="portfolio-chart">
    <div className="portfolio-chart-scale">
      <PortfolioAmount value={max}/>
      {max !== min && <PortfolioAmount value={min}/>}
    </div>
    <div className="portfolio-chart-plot" {...cursor.handlers}>
      <svg ref={cursor.svg} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Изменение оценочного капитала в долларах">
        {point && <line className="portfolio-chart-guide" x1={point.x} x2={point.x}
          y1="0" y2="100" vectorEffect="non-scaling-stroke"/>}
        {curve ? <path d={curve.path} vectorEffect="non-scaling-stroke"/>
          : <circle className="portfolio-chart-point" cx={lastPoint.x} cy={lastPoint.y} r="0.01" stroke="currentColor" strokeWidth="8" vectorEffect="non-scaling-stroke"/>}
      </svg>
      {point && <>
        <span className="portfolio-chart-marker" aria-hidden="true" style={{left: `${point.x}%`, top: `${point.y}%`}}/>
        <ChartTooltip className="portfolio-chart-tooltip" x={point.x} y={point.y}>
          <time dateTime={new Date(time * 1000).toISOString()}>{formatTime(time)}</time>
          <strong>
            <span className="portfolio-chart-estimate" aria-hidden={!!sample}>≈</span>
            <PortfolioAmount value={value}/>
          </strong>
        </ChartTooltip>
      </>}
    </div>
    <div className="portfolio-chart-dates">
      <span>{formatTime(from)}</span>
      {until > from && <span>{formatTime(until)}</span>}
    </div>
  </div>
}

export function PortfolioHistoryChart({tdpId, days}: {tdpId: number | null; days: number}) {
  const load = useCallback((signal: AbortSignal) => {
    const until = Math.floor(Date.now() / 1000)
    return portfolioApi.history(tdpId, until - days * secondsInDay, until, signal)
  }, [tdpId, days])
  const query = usePortfolioData(load)
  const interval = days === 7 ? secondsInSixHours : days === 30 ? secondsInDay : null
  return <PortfolioSection title="История капитала" className="portfolio-history" {...query}>
    {query.data && <CapitalLine key={days} history={query.data} interval={interval}/>}
    <p className="portfolio-history-caption">{days === 1 ? 'Снимки' : days === 7 ? 'Среднее за 6 ч UTC' : 'Среднее за сутки UTC'} · ≈ между оценками</p>
  </PortfolioSection>
}
