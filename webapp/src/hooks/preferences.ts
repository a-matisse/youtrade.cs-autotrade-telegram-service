import {useState} from 'react'

// Only validated UI choices belong here. Navigation state lives in this tab only.
const local = new Map<string, string | null>()
const entries = new Map<string, Map<string, string>>()
const prefix = (owner: number | 'public') => `ycs:v1:${owner}:`

function read(key: string) {
  if (local.has(key)) return local.get(key)
  try { return localStorage.getItem(key) } catch { return null }
}

function save(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    local.delete(key)
  } catch { local.set(key, value) }
}

export function forgetAccount(owner: number) {
  for (const name of ['period', 'portfolio', 'status']) save(prefix(owner) + name, null)
  clearTab(owner)
}

export function clearTab(owner: number) {
  for (const key of entries.keys()) if (key.startsWith(prefix(owner))) entries.delete(key)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === null) local.clear()
    else if (event.key.startsWith('ycs:v1:')) local.delete(event.key)
  })
}

export function useChoice<T extends string>(owner: number | 'public', name: string, fallback: T,
  valid: (value: string) => boolean, persistent: boolean | 'tab' = true) {
  const key = prefix(owner) + name
  const entry = typeof window === 'undefined' ? 'static' : window.history.state?.key ?? 'default'
  const [value, setValue] = useState<T>(() => {
    let saved = entries.get(key)?.get(entry)
    if (saved === undefined && persistent === 'tab') {
      try { saved = sessionStorage.getItem(key) ?? undefined } catch { /* use memory */ }
    }
    if (saved === undefined && persistent === true) saved = read(key) ?? undefined
    return saved && valid(saved) ? saved as T : fallback
  })

  function choose(next: T) {
    if (next !== fallback && !valid(next)) return
    const history = entries.get(key) ?? new Map<string, string>()
    history.set(entry, next)
    entries.set(key, history)
    if (persistent === true) save(key, next === fallback ? null : next)
    if (persistent === 'tab') {
      try { sessionStorage.setItem(key, next) } catch { /* use memory */ }
    }
    setValue(next)
  }
  return [value, choose] as const
}

export function discardPortfolio(owner: number, missing: string) {
  const key = prefix(owner) + 'portfolio'
  for (const [entry, value] of entries.get(key) ?? []) {
    if (value === missing) entries.get(key)?.delete(entry)
  }
  if (read(key) === missing) save(key, null)
}
