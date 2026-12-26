import {useEffect, useRef, useState} from 'react'

export function useAnimatedNumber(target: number | null, {delay = 0, duration = 180, paused = false} = {}) {
  const [value, setValue] = useState(target)
  const current = useRef(target)
  const [reduce, setReduce] = useState(() => typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduce(motion.matches)
    motion.addEventListener('change', update)
    return () => motion.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (target === null) {
      current.current = null
      setValue(null)
      return
    }
    if (current.current === target || (paused && !reduce)) return
    if (current.current === null || reduce) {
      current.current = target
      setValue(target)
      return
    }

    const from = current.current
    let frame = 0
    const timer = window.setTimeout(() => {
      const started = performance.now()
      const animate = (time: number) => {
        const progress = Math.min(1, (time - started) / duration)
        const next = from + (target - from) * (1 - (1 - progress) ** 3)
        current.current = next
        setValue(next)
        if (progress < 1) frame = requestAnimationFrame(animate)
      }
      frame = requestAnimationFrame(animate)
    }, delay)

    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [target, delay, duration, paused, reduce])

  return reduce || target === null ? target : value ?? target
}
