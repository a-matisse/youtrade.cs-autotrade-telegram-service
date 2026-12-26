import {useEffect, useRef, useState} from 'react'
import type {PortfolioBreakdown, PortfolioCapital, PortfolioSummary} from '../../api/portfolioTypes'
import {useChoice} from '../../hooks/preferences'
import {PortfolioAmount} from './PortfolioAmount'
import {PortfolioMetrics} from './PortfolioSection'
import icons from '../../../../shared/site/icons.svg?no-inline'

type MarketBalance = PortfolioBreakdown['marketBalances'][number]

function saleBalances(portfolios: PortfolioBreakdown[]) {
  const balancesByAccount = new Map<string, MarketBalance>()
  for (const {marketBalances} of portfolios) {
    for (const balance of marketBalances) {
      if (balance.side !== 'SELL') continue
      const key = `${balance.market}:${balance.accountId}`
      const previous = balancesByAccount.get(key)
      if (!previous || (balance.observedAt ?? 0) > (previous.observedAt ?? 0))
        balancesByAccount.set(key, balance)
    }
  }
  const balances = [...balancesByAccount.values()]
  const total = (field: 'availableUsd' | 'pendingUsd') => {
    if (!balances.length || balances.some(balance => balance[field] === null)) return null
    return balances.reduce((sum, balance) => sum + (balance[field] ?? 0), 0)
  }
  return {available: total('availableUsd'), pending: total('pendingUsd')}
}

function BalanceHint({pending = false}: {pending?: boolean}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const label = pending ? 'В ожидании' : 'Доступно'
  useEffect(() => {
    if (!open) return
    const close = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return <button type="button" ref={ref} className="site-control site-control--quiet site-control--icon balance-hint"
    aria-label={label} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
    onPointerEnter={event => { if (event.pointerType !== 'touch') setOpen(true) }}
    onPointerLeave={event => { if (event.pointerType !== 'touch') setOpen(false) }}
    onClick={() => setOpen(true)}>
    <svg aria-hidden="true"><use href={icons + (pending ? '#snowflake' : '#flame')}/></svg>
    {open && <span role="tooltip">{label}</span>}
  </button>
}

function BalancePair({title, available, pending}: {title: string; available: number | null; pending: number | null}) {
  return <div className="portfolio-balance-row">
    <h3>{title}</h3>
    <dl className="portfolio-balance-pair">
      <div>
        <dt className="portfolio-visually-hidden">Доступно</dt>
        <dd><BalanceHint/><PortfolioAmount value={available}/></dd>
      </div>
      <div className="portfolio-pending-balance">
        <dt className="portfolio-visually-hidden">В ожидании</dt>
        <dd><BalanceHint pending/><PortfolioAmount value={pending}/></dd>
      </div>
    </dl>
  </div>
}

export function PortfolioCapitalDetails({summary}: {summary: PortfolioSummary}) {
  const {capital, portfolios} = summary
  const sale = saleBalances(portfolios)

  return <>
    <div className="portfolio-balance-rows">
      <BalancePair title="Покупка" available={capital.buyAvailableUsd} pending={capital.buyPendingUsd}/>
      <BalancePair title="Продажа" available={sale.available} pending={sale.pending}/>
    </div>
    <section className="portfolio-valuation">
      <div className="portfolio-valuation-header">
        <h3>Оценка предметов{' '}
          <span className="portfolio-caption-count"
            aria-label={`Оценено ${capital.valuedPositionCount} из ${capital.positionCount}`}>
            {capital.valuedPositionCount}/{capital.positionCount}
          </span>
        </h3>
        <strong><PortfolioAmount value={capital.inventoryEstimatedUsd}/></strong>
      </div>
      <PortfolioMetrics values={[
        ['Себестоимость', <PortfolioAmount value={capital.matchedOpenCostUsd}/>],
        ['Ожидаемая прибыль', <PortfolioAmount value={capital.estimatedPnlUsd} signed/>],
        ['Доходность к себестоимости', <PortfolioAmount value={capital.estimatedReturnPercent} percent signed/>],
      ]}/>
    </section>
    {capital.partial && <p className="portfolio-note">Часть данных отсутствует или устарела</p>}
  </>
}

export function PortfolioDistribution({capital, owner, tdpId}: {capital: PortfolioCapital; owner: number; tdpId: number | null}) {
  const [selectedKind, setSelectedKind] = useChoice<string>(owner, 'segment-' + tdpId, '', value => ['sale','items','buy'].includes(value), false)
  const {buyAvailableUsd, buyPendingUsd, saleCashEstimatedUsd, inventoryEstimatedUsd} = capital
  const buy = buyAvailableUsd === null || buyPendingUsd === null ? null : buyAvailableUsd + buyPendingUsd
  const buckets = [
    {kind: 'buy', label: 'Покупка', value: buy},
    {kind: 'sale', label: 'Продажа', value: saleCashEstimatedUsd},
    {kind: 'items', label: 'Предметы', value: inventoryEstimatedUsd},
  ]
  const incomplete = capital.partial || buckets.some(bucket => bucket.value === null)
  const total = buckets.reduce((sum, bucket) => sum + (bucket.value ?? 0), 0)
  let offset = 0
  const segments = total > 0 ? buckets.filter(bucket => (bucket.value ?? 0) > 0).map(bucket => {
    const percent = (bucket.value ?? 0) * 100 / total
    const segment = {...bucket, percent, offset}
    offset += percent
    return segment
  }) : []
  const selected = segments.find(segment => segment.kind === selectedKind)
  const active = selected ?? segments.reduce<(typeof segments)[number] | undefined>((largest, segment) =>
    !largest || segment.percent > largest.percent ? segment : largest, undefined)

  return <><div className="portfolio-distribution">
    <div className="portfolio-distribution-ring">
      <svg viewBox="-4 -4 108 108" role="group" aria-label="Доли капитала">
        <circle className="portfolio-distribution-track" cx="50" cy="50" r="38"/>
        {segments.map(({kind, label, percent, offset: start}) => {
          const gap = segments.length > 1 ? Math.min(.7, percent / 4) : 0
          const arc = percent - gap
          return <circle className="portfolio-distribution-segment" key={kind} data-kind={kind}
            cx="50" cy="50" r="38" pathLength="100" transform="rotate(-90 50 50)"
            strokeDasharray={`${arc} ${100 - arc}`} strokeDashoffset={-start - gap / 2}
            tabIndex={0} aria-label={label}
            onPointerEnter={() => setSelectedKind(kind)} onFocus={() => setSelectedKind(kind)}
          />
        })}
      </svg>
      {active ? <output className="portfolio-distribution-percent" data-kind={active.kind}>
        <PortfolioAmount key={active.kind} value={active.percent} percent/>
      </output> : <span className="portfolio-distribution-percent">
        {incomplete ? '—' : <PortfolioAmount value={0}/>}
      </span>}
    </div>
    <dl className="portfolio-distribution-legend">
      {buckets.map(({kind, label, value}) => <div key={kind} data-kind={kind} data-active={active?.kind === kind}>
        <dt>{label}</dt><dd><PortfolioAmount value={value}/></dd>
      </div>)}
    </dl>
  </div>
  {incomplete && <p className="portfolio-note">{active ? 'Доли рассчитаны по доступным данным' : 'Недостаточно данных для расчёта долей'}</p>}</>
}
