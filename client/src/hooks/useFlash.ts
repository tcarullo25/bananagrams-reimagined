import { useEffect, useState } from 'react'

/** Shows a value for `ms` after it changes (e.g. a teammate's "look here"), then null. */
export function useFlash<T>(value: T | null, ms: number): T | null {
  const [shown, setShown] = useState<T | null>(null)
  useEffect(() => {
    if (value === null) return
    setShown(value)
    const t = setTimeout(() => setShown(null), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return shown
}
