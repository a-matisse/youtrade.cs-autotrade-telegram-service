import {createContext, useContext} from 'react'

export const privacyKey = 'ycs-hide-finances'

export const PortfolioPrivacyContext = createContext({hidden: false, toggle: () => {}})
export const usePortfolioPrivacy = () => useContext(PortfolioPrivacyContext)

export function readPortfolioPrivacy() {
  let hidden = false
  try { hidden = sessionStorage.getItem(privacyKey) === 'true' } catch { /* optional */ }
  try { return hidden || localStorage.getItem(privacyKey) === 'true' } catch { return hidden }
}

export function pinPrivacy(hidden: boolean) {
  try { sessionStorage.setItem(privacyKey, String(hidden)) } catch { /* optional */ }
}

export function savePortfolioPrivacy(hidden: boolean) {
  pinPrivacy(hidden)
  try { localStorage.setItem(privacyKey, String(hidden)) } catch { /* optional */ }
}
