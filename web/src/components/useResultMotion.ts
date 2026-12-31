import { useLayoutEffect, useRef } from 'react'

/** Update results in place, retaining focus, expanded details and scroll position. */
export function useResultMotion<T extends HTMLElement>(revision: unknown) {
  const target = useRef<T>(null)
  useLayoutEffect(() => {
    const element = target.current
    if (!element?.animate) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    if (reduced.matches) return

    const animation = element.animate([
      { opacity: .55, translate: '0 5px' },
      { opacity: 1, translate: '0 0' },
    ], { duration: 190, easing: 'ease-out' })
    function stop() { animation.cancel() }
    reduced.addEventListener('change', stop, { once: true })
    return () => {
      reduced.removeEventListener('change', stop)
      stop()
    }
  }, [revision])
  return target
}
