import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {useChoice} from '../../hooks/preferences'
import {portfolioApi} from '../../api/portfolio'
import type {ListingStatus} from '../../api/portfolioTypes'
import {useNotifications} from '../ui/notifications'
import {formatTime, marketName} from './format'
import {PortfolioAmount} from './PortfolioAmount'
import {PortfolioFilter} from './PortfolioFilter'
import {PortfolioSection} from './PortfolioSection'
import {usePortfolioData} from './usePortfolioData'

const desktopQuery = '(min-width: 961px)'
const listings: Record<ListingStatus, string> = {
  NOT_LISTED: 'Не выставлен',
  TO_BE_LISTED: 'Готовится к продаже',
  LISTED: 'Выставлен',
  DELISTED: 'Снят с продажи',
}

export function PortfolioPositions({tdpId, owner}: {tdpId: number | null; owner: number}) {
  const [desktop, setDesktop] = useState(false)
  useEffect(() => {
    const media = window.matchMedia(desktopQuery)
    const update = () => setDesktop(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const {dismiss} = useNotifications()
  const [status, setStatus] = useChoice<ListingStatus | ''>(owner, 'status', '', value => Object.hasOwn(listings, value))
  const [stored, setStored] = useChoice<string>(owner, 'pages', '', value => !!value, false)
  const scope = String(tdpId) + '/' + status + '/'
  const cursors = stored.startsWith(scope) ? stored.slice(scope.length).split(',').map(Number) : [0]
  const afterId = cursors[cursors.length - 1]
  const load = useCallback((signal: AbortSignal) => portfolioApi.positions(tdpId, status, afterId, signal),
    [tdpId, status, afterId])
  const query = usePortfolioData(load, desktop)
  useEffect(() => {
    if ((stored && !stored.startsWith(scope)) || (afterId && (query.data?.positions.length === 0 || [400, 404, 410, 422].includes(query.status ?? 0))))
      setStored('')
  }, [stored, scope, afterId, query.data, query.status, setStored])
  const pager = useRef<HTMLDivElement>(null)
  const [turn, setTurn] = useState<{scope: string; section: HTMLElement; top: number; scroll: number} | null>(null)
  function turnPage(stack: number[]) {
    const nav = pager.current
    if (!nav || !nav.parentElement || query.loading) return
    // Reserve the height before removing the rows. Disabling a focused button can
    // force layout midway through the React commit and clamp the document scroll.
    const section = nav.parentElement
    section.style.minHeight = section.getBoundingClientRect().height + 'px'
    setTurn({scope, section, top: nav.getBoundingClientRect().top, scroll: window.scrollY})
    setStored(scope + stack.join(','))
  }

  useLayoutEffect(() => {
    if (!turn) return
    const sameList = desktop && turn.scope === scope
    if (sameList && (!query.data || (afterId && !query.data.positions.length))) return
    // Respect manual scrolling while waiting. The final page can have fewer rows.
    const keepAnchor = sameList && Math.abs(window.scrollY - turn.scroll) < 2
    turn.section.style.removeProperty('min-height')
    if (keepAnchor && pager.current) {
      const delta = pager.current.getBoundingClientRect().top - turn.top
      if (Math.abs(delta) > 1) window.scrollBy({top: delta, behavior: 'instant'})
    }
    setTurn(null)
  }, [turn, scope, desktop, query.data, afterId])

  if (!desktop) return null
  const next = query.data?.nextAfterId
  const nextAfterId = next && next > afterId ? next : null

  const pending = turn?.scope === scope && !query.data?.positions.length
  const pagination = (pending || cursors.length > 1 || nextAfterId !== null) &&
    <div ref={pager} className="portfolio-pagination">
      <button type="button" className="site-control site-control--quiet" disabled={query.loading || cursors.length === 1}
        onClick={() => turnPage(cursors.slice(0, -1))}>Назад</button>
      <button type="button" className="site-control site-control--quiet" disabled={nextAfterId === null}
        onClick={() => { if (nextAfterId !== null) turnPage([...cursors, nextAfterId]) }}>Далее</button>
    </div>

  return <PortfolioSection title="Открытые позиции" {...query} className="portfolio-wide"
    footer={pagination}
    actions={<PortfolioFilter label="Статус" value={status} onChange={event => {
      dismiss()
      setStatus(event.target.value as ListingStatus | '')
      setStored('')
    }}>
      <option value="">Все статусы</option>
      {Object.entries(listings).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
    </PortfolioFilter>}>
    {query.data?.positions.length ? <div className="portfolio-table-scroll" tabIndex={0} role="region" aria-label="Прокрутка открытых позиций">
      <table className="portfolio-table" aria-label="Открытые позиции">
        <thead><tr>
          <th scope="col">Предмет</th><th scope="col">Статус</th><th scope="col">Покупка</th>
          <th scope="col">Себестоимость</th><th scope="col">К получению</th><th scope="col">Ожидаемый результат</th>
        </tr></thead>
        <tbody>{query.data.positions.map(position => <tr key={position.positionId}>
          <th scope="row">{position.itemName}<small>{marketName(position.boughtOn)} → {marketName(position.destination)}</small></th>
          <td>{listings[position.listingStatus]}{position.held && <small>Удержание до {formatTime(position.unlockAt)}</small>}</td>
          <td>{formatTime(position.purchasedAt)}</td>
          <td><PortfolioAmount value={position.purchaseCostUsd}/></td>
          <td><PortfolioAmount value={position.estimatedNetProceedsUsd}/></td>
          <td><PortfolioAmount value={position.estimatedPnlUsd} signed/>
            <small><PortfolioAmount value={position.estimatedReturnPercent} percent signed/></small>
          </td>
        </tr>)}</tbody>
      </table>
    </div> : <p>Открытых позиций пока нет</p>}
  </PortfolioSection>
}
