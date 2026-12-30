import {lazy, Suspense, useState} from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { PublicOnly, RequireAuth } from './routes/Guards'
import { SiteLayout } from './components/layout/SiteLayout'
import type { HeaderExtras } from './components/layout/SiteHeader'
import { useBefore, useWinter } from './rewind/useWinter'
import { Snow } from './rewind/Winter'
import { SessionLoading } from './components/ui/States'
import { LandingPage } from './pages/LandingPage'
import { AuthPage } from './pages/AuthPage'
import { AuthCallbackPage } from './pages/AuthCallbackPage'
import { DashboardPage } from './pages/DashboardPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OffersPage } from './pages/OffersPage'

// The build selects the release. Public and private readiness are checked independently.
const edition = import.meta.env.VITE_REWIND_EDITION ?? 'rewind-2026'
const Rewind = edition && /^[\w-]{1,64}$/.test(edition) ? lazy(() => import('./rewind/Rewind')) : null

export default function App() {
  const [extras, setExtras] = useState<HeaderExtras>()
  const inSeason = useBefore(Date.parse('2027-01-21T00:00:00+03:00'))
  const winter = useWinter(!!Rewind && inSeason, null)
  return <Routes>
    <Route element={<SiteLayout extras={{...extras, brand: winter.brand, theme: winter.theme}}>
      {winter.mounted && <Snow leaving={!winter.active}/>}
      <Outlet/>
    </SiteLayout>}>
      <Route path="/" element={<LandingPage />} />
      {Rewind && <Route path="/rewind" element={<div className="rw-public-route">
        <Suspense fallback={null}><Rewind edition={edition}/></Suspense>
      </div>}/>}
      <Route path="/terms" element={<OffersPage />} />
      <Route path="/offers" element={<Navigate to="/terms" replace />} />
      <Route element={<PublicOnly />}><Route path="/auth" element={<AuthPage />} /></Route>
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/connect-bot" element={<Navigate to="/dashboard" replace/>} />
      <Route element={<RequireAuth />}>
        <Route path="/dashboard" element={Rewind
          ? <Suspense fallback={<SessionLoading/>}><Rewind edition={edition} setHeaderExtras={setExtras} winter={winter}/></Suspense>
          : <DashboardPage/>}/>
        <Route path="/accounts" element={<Navigate to="/dashboard" replace />} />
        <Route path="/portfolio" element={<Navigate to="/dashboard" replace />} />
        <Route path="/parameters" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dictionaries" element={<Navigate to="/dashboard" replace />} />
      </Route>
      <Route path="/home" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  </Routes>
}
