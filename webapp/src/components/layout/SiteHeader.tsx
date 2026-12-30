import {useEffect, useRef, type ReactNode} from 'react'
import logo from '../../assets/brand/youtrade-mark-transparent.png'
import {SiteLink} from './SiteLink'
import {SiteAccountMenu} from './SiteAccountMenu'
import {SiteNavigation} from './SiteNavigation'
import {SiteThemeButton} from './SiteThemeButton'
import {CurrencyTicker} from './CurrencyTicker'
import '../../../../shared/site/header.css'
import {bindHeaderMenus, closeHeaderMenus} from '../../../../shared/site/menus'
import icons from '../../../../shared/site/icons.svg?no-inline'

export type HeaderExtras = {badge?: ReactNode; theme?: ReactNode; menu?: ReactNode; brand?: ReactNode}

export function SiteHeader({pathname = '/', hash = '', standalone = false, extras}: {
    extras?: HeaderExtras
    pathname?: string
    hash?: string
    standalone?: boolean
}) {
    const header = useRef<HTMLElement>(null)
    useEffect(() => {
        if (header.current) closeHeaderMenus(header.current)
    }, [pathname, hash])
    useEffect(() => {
        if (header.current) return bindHeaderMenus(header.current)
    }, [])
    const navigation = <SiteNavigation pathname={pathname} hash={hash}/>
    const brand = <SiteLink className="site-brand" href="/" aria-label="Y.CS — на главную"><img src={logo} alt=""/><span>Y.CS</span></SiteLink>
    return <header className="site-header" ref={header}>
        <CurrencyTicker/>
        <div className="site-header-inner">
            {extras?.brand ? <div className="site-brand-group">{brand}{extras.brand}</div> : brand}
            {navigation}
            <div className="site-actions">
                {extras?.theme}
                {!standalone && <SiteThemeButton/>}
                <SiteAccountMenu pathname={pathname} badge={extras?.badge}>{extras?.menu}</SiteAccountMenu>
                <details className="site-mobile-nav"><summary className="site-control site-control--quiet site-control--icon" aria-label="Меню"><svg aria-hidden="true"><use href={`${icons}#menu`}/></svg></summary>{navigation}</details>
            </div>
        </div>
    </header>
}
