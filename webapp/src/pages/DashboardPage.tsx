import {useCallback, useEffect, useRef, useState} from 'react'
import {portfolioApi} from '../api/portfolio'
import {useAuth} from '../auth/authState'
import {discardPortfolio, useChoice} from '../hooks/preferences'
import type {PortfolioBreakdown} from '../api/portfolioTypes'
import {useNotifications} from '../components/ui/notifications'
import {marketName} from '../components/portfolio/format'
import {PortfolioAmount} from '../components/portfolio/PortfolioAmount'
import {PortfolioCapitalDetails, PortfolioDistribution} from '../components/portfolio/PortfolioCapital'
import {PortfolioFilter} from '../components/portfolio/PortfolioFilter'
import {PortfolioHistoryChart} from '../components/portfolio/PortfolioHistoryChart'
import {PortfolioPositions} from '../components/portfolio/PortfolioPositions'
import {PortfolioMetrics, PortfolioSection} from '../components/portfolio/PortfolioSection'
import {pulse, Updates} from '../components/portfolio/updates'
import {usePortfolioData} from '../components/portfolio/usePortfolioData'
import './DashboardPage.css'

const historyPeriods = [[1, '24 часа'], [7, '7 дней'], [30, '30 дней']] as const

const loadOverview = (signal: AbortSignal) => portfolioApi.summary(null, signal)

function portfolioName(portfolio: PortfolioBreakdown) {
  return portfolio.name?.trim() || `${marketName(portfolio.source)} → ${marketName(portfolio.destination)}`
}

function midnightToday() {
  return new Date().setHours(0, 0, 0, 0) / 1000
}

function Performance({tdpId}: {tdpId: number | null}) {
  const [from, setFrom] = useState(midnightToday)
  useEffect(() => {
    let timer: number
    const check = () => {
      window.clearTimeout(timer)
      setFrom(midnightToday())
      timer = window.setTimeout(check, new Date().setHours(24, 0, 0, 0) - Date.now() + 1)
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.clearTimeout(timer)
    }
  }, [])
  const load = useCallback((signal: AbortSignal) => {
    const until = Math.floor(Date.now() / 1000)
    return portfolioApi.performance(tdpId, from, Math.max(until, from + 1), signal)
  }, [tdpId, from])
  const query = usePortfolioData(load)
  const {data} = query
  return <PortfolioSection title="Доходы за сегодня" count={data?.tradeCount} className="portfolio-income" {...query}
    actions={data && <strong className="portfolio-total"><PortfolioAmount value={data.incomeUsd} signed highlight/></strong>}>
    {data && <>
      <PortfolioMetrics values={[
        ['Себестоимость', <PortfolioAmount value={data.matchedCostUsd}/>],
        ['После продажи', <PortfolioAmount value={data.netProceedsUsd}/>],
        ['% от оборота продаж', <PortfolioAmount value={data.incomePercent} percent signed/>],
      ]}/>
      {data.unmatchedCount > 0 && <p className="portfolio-note">Записей без пары цен — {data.unmatchedCount}</p>}
    </>}
  </PortfolioSection>
}

export function DashboardPage({children}: {children?: React.ReactNode}) {
  const {user} = useAuth()
  return user && <Workspace key={user.id} owner={user.id}>{children}</Workspace>
}

function Workspace({owner, children}: {owner: number; children?: React.ReactNode}) {
  const overview = usePortfolioData(loadOverview)
  const {dismiss} = useNotifications()
  const [saved, choosePortfolio] = useChoice<string>(owner, 'portfolio', '', value => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)))
  const [period, choosePeriod] = useChoice<string>(owner, 'period', '30', value => ['1', '7', '30'].includes(value))
  const [removed, setRemoved] = useState(false)
  const tdpId = !removed && overview.data?.portfolios.some(item => item.tdpId === Number(saved)) ? Number(saved) : null
  const checking = !!saved && !removed && !overview.data
  useEffect(() => {
    if (!removed && saved && overview.data && tdpId === null) {
      discardPortfolio(owner, saved)
      setRemoved(true)
    }
  }, [owner, saved, overview.data, removed, tdpId])
  const load = useCallback((signal: AbortSignal) => portfolioApi.summary(tdpId, signal), [tdpId])
  const selected = usePortfolioData(load, tdpId !== null)
  const summary = tdpId === null ? overview : selected
  const {data} = summary
  const lastSignal = useRef(-Infinity)
  const changed = useCallback((section: HTMLElement) => {
    const now = performance.now()
    if (now - lastSignal.current < 15_000) return
    lastSignal.current = now
    pulse(section.querySelector('h2'))
  }, [])

  return <main className="portfolio-page">
    <header className="portfolio-header">
      <h1>Личный кабинет</h1>
      {children}
      <div className="portfolio-filters">
        <PortfolioFilter label="Портфель" value={tdpId ?? ''} disabled={!overview.data?.portfolios.length} onChange={event => {
          dismiss()
          setRemoved(false)
          choosePortfolio(event.target.value)
        }}>
          <option value="">Все портфели</option>
          {overview.data?.portfolios.map(portfolio => <option key={portfolio.tdpId} value={portfolio.tdpId}>
            {portfolioName(portfolio)}
          </option>)}
        </PortfolioFilter>
        <PortfolioFilter label="Период" value={period} onChange={event => {
          dismiss()
          choosePeriod(event.target.value)
        }}>
          {historyPeriods.map(([days, label]) => <option key={days} value={days}>{label}</option>)}
        </PortfolioFilter>
      </div>
    </header>
    {checking ? <PortfolioSection title="Проверяем доступность портфеля" {...overview}>{null}</PortfolioSection> :
      <Updates.Provider value={changed}>
        <div className="portfolio-grid">
          <div className="portfolio-charts">
            <PortfolioSection title="Распределение капитала" {...summary} scope={tdpId} reportError={false}>
              {data && <PortfolioDistribution key={tdpId} owner={owner} tdpId={tdpId} capital={data.capital}/>}
            </PortfolioSection>
            <PortfolioHistoryChart tdpId={tdpId} days={Number(period)}/>
          </div>
          <div className="portfolio-overview">
            <PortfolioSection title="Капитал" {...summary} scope={tdpId}
              actions={data && <strong className="portfolio-total"><PortfolioAmount key={tdpId} value={data.capital.totalCapitalUsd} highlight/></strong>}>
              {data && <PortfolioCapitalDetails summary={data}/>}
            </PortfolioSection>
            <Performance tdpId={tdpId}/>
          </div>
          <PortfolioPositions owner={owner} tdpId={tdpId}/>
        </div>
      </Updates.Provider>}
  </main>
}
