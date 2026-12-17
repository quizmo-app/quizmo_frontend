import { useEffect, useState } from 'react'

/** Horloge monotone (`performance.now`) rafraîchie pendant un compte à rebours. */
export function useNow(active: boolean, intervalMs = 200): number {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(performance.now()), intervalMs)
    return () => clearInterval(timer)
  }, [active, intervalMs])
  return now
}
