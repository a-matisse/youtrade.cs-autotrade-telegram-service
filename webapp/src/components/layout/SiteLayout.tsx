import {useEffect, useState, type ReactNode} from 'react'
import {useLocation} from 'react-router-dom'
import {SiteHeader, type HeaderExtras} from './SiteHeader'
import {SiteFooter} from './SiteFooter'
import {SiteNotifications} from '../ui/SiteNotifications'
import {PortfolioPrivacyContext, privacyKey, pinPrivacy, readPortfolioPrivacy, savePortfolioPrivacy} from '../portfolio/portfolioPrivacy'

export function SiteLayout({children, extras}: {children: ReactNode; extras?: HeaderExtras}) {
    const {pathname, hash} = useLocation()
    const [hidden, setHidden] = useState(readPortfolioPrivacy)
    useEffect(() => {
        if (readPortfolioPrivacy()) {
            pinPrivacy(true)
            try {
                if (localStorage.getItem(privacyKey) === null) savePortfolioPrivacy(true)
            } catch { /* Local tab remains hidden. */ }
        }
        const secure = (event: StorageEvent | PageTransitionEvent) => {
            if ('key' in event && event.key !== privacyKey) return
            if (('newValue' in event && event.newValue === 'true') || readPortfolioPrivacy()) {
                pinPrivacy(true)
                setHidden(true)
            }
        }
        window.addEventListener('storage', secure)
        window.addEventListener('pageshow', secure)
        return () => {
            window.removeEventListener('storage', secure)
            window.removeEventListener('pageshow', secure)
        }
    }, [])
    useEffect(() => {
        if (!hash) {window.scrollTo(0, 0); return}
        try { document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView() }
        catch { /* A malformed fragment must not interrupt navigation. */ }
    }, [pathname, hash])
    return <PortfolioPrivacyContext.Provider value={{hidden, toggle: () => {savePortfolioPrivacy(!hidden); setHidden(!hidden)}}}>
        <SiteNotifications>
            <SiteHeader pathname={pathname} hash={hash} extras={extras}/>
            {children}
            <SiteFooter/>
        </SiteNotifications>
    </PortfolioPrivacyContext.Provider>
}
