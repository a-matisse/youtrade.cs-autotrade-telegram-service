import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {portfolioApi} from '../../api/portfolio'
import {PortfolioAmount} from '../portfolio/PortfolioAmount'
import {usePortfolioPrivacy} from '../portfolio/portfolioPrivacy'
import {usePortfolioData} from '../portfolio/usePortfolioData'
import {useNotifications} from '../ui/notifications'
import icons from '../../../../shared/site/icons.svg?no-inline'

export function SitePortfolioBalance({active}: {active: boolean}) {
    const {hidden, toggle} = usePortfolioPrivacy()
    const {data, error, loading, reload, stale, updatedAt} = usePortfolioData(portfolioApi.wallet, active)
    const {error: notifyError} = useNotifications()
    useEffect(() => {
        if (error && !stale) notifyError(error, 'Не удалось загрузить сервисный баланс')
    }, [error, stale, notifyError])

    // Stop polling and remove controls from keyboard navigation immediately on exit.
    // Keep only the displayed value for the opacity transition, scoped to this user.
    const slot = useRef<HTMLDivElement>(null)
    const [outgoing, setOutgoing] = useState<number | null>(null)
    const amount = data?.serviceBalanceUsd ?? null
    useLayoutEffect(() => {
        const element = slot.current!
        element.inert = !active
        if (active) {
            setOutgoing(hidden ? null : amount)
            return
        }
        const fade = element.getAnimations().find(animation =>
            'transitionProperty' in animation && animation.transitionProperty === 'opacity')
        if (!fade || hidden) {
            setOutgoing(null)
            return
        }
        let cancelled = false
        const clear = () => { if (!cancelled) setOutgoing(null) }
        fade.finished.then(clear, clear)
        return () => { cancelled = true }
    }, [active, amount, hidden])

    return <div className="site-wallet-slot" ref={slot} aria-hidden={!active}>
        <div className="site-wallet-content">
            <button className="site-control site-control--quiet site-control--icon" type="button"
                aria-label="Скрывать суммы" aria-pressed={hidden}
                title={hidden ? 'Показать суммы' : 'Скрыть суммы'} onClick={toggle}>
                <svg aria-hidden="true"><use href={`${icons}#${hidden ? 'eye-off' : 'eye'}`}/></svg>
            </button>
            {error && !stale ? <button className="site-control site-control--quiet site-wallet-retry" type="button"
                aria-label="Загрузить сервисный баланс ещё раз" onClick={reload}>—</button>
                : <span className="site-wallet-balance" role="group" aria-label="Сервисный баланс" aria-busy={loading} data-stale={stale || undefined}
                    title={stale && updatedAt ? 'Устарело. Получено ' + new Date(updatedAt).toLocaleString('ru-RU') : undefined}>
                    {stale ? <button type="button" onClick={reload} className="site-control site-control--quiet site-wallet-refresh"
                        aria-label="Баланс устарел. Обновить">
                        <PortfolioAmount value={data?.serviceBalanceUsd ?? null}/>
                        <span className="site-wallet-warning">Устарело · обновить</span>
                    </button> : <PortfolioAmount highlight={active} value={active ? amount : outgoing}/>}
                </span>}
        </div>
    </div>
}
