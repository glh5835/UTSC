import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/** In-memory positions by router entry. A lazy route may need several renders
 * before the list is tall enough for the previous scroll position. */
export function PagePosition() {
  const { pathname, key: entry, search } = useLocation()
  // Hash changes made outside the router may all have the same default entry.
  const key = entry === 'default' ? pathname + search : entry
  const action = useNavigationType()
  const cache = useRef(new Map<string, number>())
  const lastPath = useRef(pathname)
  useLayoutEffect(() => {
    const prior = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => { history.scrollRestoration = prior }
  }, [])
  useLayoutEffect(() => {
    const positions = cache.current
    const target = action === 'POP' ? positions.get(key) : undefined
    const changedPage = lastPath.current !== pathname
    lastPath.current = pathname
    const watch = new ResizeObserver(restore)
    function stop() { watch.disconnect() }
    function restore() {
      if (target == null) return
      window.scrollTo(0, target)
      if (Math.abs(window.scrollY - target) < 2) stop()
    }
    if (target != null) {
      watch.observe(document.body)
      restore()
    } else if (changedPage) {
      window.scrollTo(0, 0)
    }
    const timer = window.setTimeout(stop, 4000)
    const interrupt = ['pointerdown', 'wheel', 'keydown', 'touchstart']
    for (const name of interrupt) window.addEventListener(name, stop, { passive: true })
    function save() {
      if (!document.querySelector('dialog[open]')) positions.set(key, window.scrollY)
    }
    window.addEventListener('scroll', save, { passive: true })
    save()
    if (positions.size > 60) positions.delete(positions.keys().next().value!)
    return () => {
      window.removeEventListener('scroll', save)
      for (const name of interrupt) window.removeEventListener(name, stop)
      window.clearTimeout(timer)
      stop()
    }
  }, [pathname, key])
  return null
}
