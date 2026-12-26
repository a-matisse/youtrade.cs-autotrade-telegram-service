import { useCallback, useEffect, useState } from 'react'
import {ApiError} from '../api/request'

export function useApiData<T>(loader: (signal: AbortSignal) => Promise<T>, refreshIntervalMs?: number, enabled = true) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    loader: typeof loader
    refreshing: boolean
    updatedAt: number | null
    status?: number
    data: T | null
    error: string | null
  } | null>(null)
  const reload = useCallback(() => setAttempt(previous => previous + 1), [])

  useEffect(() => {
    if (!enabled) { setResult(null); return }
    const controller = new AbortController()
    const {signal} = controller
    let timer: number | undefined
    let refreshAt: number | null = null

    function scheduleRefresh() {
      window.clearTimeout(timer)
      if (refreshAt === null || signal.aborted || document.hidden) return
      timer = window.setTimeout(() => {
        if (!document.hidden) void load()
      }, Math.max(0, refreshAt - Date.now()))
    }

    async function load() {
      refreshAt = null
      setResult(previous => previous?.loader === loader && previous.data != null
        ? {...previous, refreshing: true} : null)
      try {
        const data = await loader(signal)
        if (!signal.aborted) setResult({loader, data, updatedAt: Date.now(), error: null, refreshing: false})
      } catch (cause) {
        if (signal.aborted) return
        const error = cause instanceof Error ? cause.message : 'Неизвестная ошибка'
        const retryable = !(cause instanceof ApiError) || [408, 429].includes(cause.status) || cause.status >= 500
        const failure = {error, refreshing: false, status: cause instanceof ApiError ? cause.status : undefined}
        setResult(previous => refreshIntervalMs !== undefined && retryable
          && previous?.loader === loader && previous.data != null
          ? {...previous, ...failure}
          : {loader, data: null, updatedAt: null, ...failure})
      } finally {
        if (refreshIntervalMs !== undefined && !signal.aborted) {
          refreshAt = Date.now() + refreshIntervalMs
          scheduleRefresh()
        }
      }
    }

    if (document.hidden && refreshIntervalMs !== undefined) refreshAt = Date.now()
    else void load()
    if (refreshIntervalMs !== undefined) document.addEventListener('visibilitychange', scheduleRefresh)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', scheduleRefresh)
    }
  }, [loader, attempt, refreshIntervalMs, enabled])

  const current = enabled && result?.loader === loader ? result : null
  return {data: current?.data ?? null, loading: !current, error: current?.error ?? null, reload,
    stale: !!current?.error && current.data != null, updatedAt: current?.updatedAt ?? null,
    status: current?.status, refreshing: !!current?.refreshing}
}
