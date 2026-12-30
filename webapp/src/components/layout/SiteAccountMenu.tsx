import {useContext, type ReactNode} from 'react'
import {AuthStateContext, useAuth} from '../../auth/authState'
import {SiteLink} from './SiteLink'
import {ProfileAvatar} from './ProfileAvatar'
import {SitePortfolioBalance} from './SitePortfolioBalance'

export function SiteAccountMenu({pathname, badge, children}: {pathname: string; badge?: ReactNode; children?: ReactNode}) {
    const auth = useContext(AuthStateContext)
    if (auth?.loading) return <span className="site-session-status" role="status" aria-label="Проверяем вход">Проверяем вход…</span>
    if (!auth?.user) return <SiteLink className="site-control site-control--solid site-account-link" href="/auth" aria-current={pathname === '/auth' ? 'page' : undefined}>
        Войти
    </SiteLink>
    const inDashboard = pathname === '/dashboard'
    return <div className={inDashboard ? 'site-account site-account--portfolio' : 'site-account'}>
        <SitePortfolioBalance key={auth.user.id} active={inDashboard}/>
        <SiteProfileMenu inDashboard={inDashboard} badge={badge}>{children}</SiteProfileMenu>
    </div>
}

function SiteProfileMenu({inDashboard, badge, children}: {inDashboard: boolean; badge?: ReactNode; children?: ReactNode}) {
    const auth = useAuth()

    return <details className="site-profile">
        <summary className="site-control site-control--quiet site-control--icon site-profile-trigger"
            aria-label="Меню профиля">
            <ProfileAvatar profile={auth.profile} refresh={auth.refreshProfile}/>
            {badge}
        </summary>
        <div className="site-profile-menu">
            {auth.profileError && <p className="site-profile-error" role="status">{auth.profileError}</p>}
            {auth.profileMissing && <button className="site-control site-control--quiet" type="button" onClick={auth.login}>Войти заново</button>}
            <SiteLink className="site-control site-control--quiet" href="/dashboard" aria-current={inDashboard ? 'page' : undefined}>Личный кабинет</SiteLink>
            {children}
            <button className="site-control site-control--quiet" type="button" onClick={() => void auth.logout()}>Выйти</button>
        </div>
    </details>
}
