import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { marketReturnFocus } from './marketReturnFocus'

/** In-memory positions by router entry. A lazy route may need several renders
 * before the list is tall enough for the previous scroll position. */
export function PagePosition() {
  const { pathname, key: entry, search, hash } = useLocation()
  // Hash changes made outside the router may all have the same default entry.
  const key = entry === 'default' ? pathname + search : entry
  const action = useNavigationType()
  const cache = useRef(new Map<string, number>())
  const lastLocation = useRef({ entry: { pathname, key: entry, search, hash }, index: typeof window === 'undefined' ? undefined : history.state?.idx })
  useLayoutEffect(() => {
    const prior = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => { history.scrollRestoration = prior }
  }, [])
  useLayoutEffect(() => {
    const positions = cache.current
    const target = action === 'POP' ? positions.get(key) : undefined
    const previous = lastLocation.current
    const current = { entry: { pathname, key: entry, search, hash }, index: history.state?.idx }
    const changedPage = previous.entry.pathname !== pathname
    const returnFocus = marketReturnFocus.matches(current.entry, current.index, previous.entry, previous.index, action)
    marketReturnFocus.observe(previous.entry, previous.index, current.entry, current.index, action)
    lastLocation.current = current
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
    const focusFrame = returnFocus ? requestAnimationFrame(() => {
      if (document.activeElement !== document.body || document.querySelector('dialog[open]')) return
      const link = document.querySelector<HTMLElement>('main .ov-market-entry')
      if (link?.getClientRects().length) link.focus({ preventScroll: true })
    }) : undefined
    function cancelFocus() {
      if (focusFrame !== undefined) cancelAnimationFrame(focusFrame)
    }
    function interruptRestore() { stop(); cancelFocus() }
    const timer = window.setTimeout(stop, 4000)
    const interrupt = ['pointerdown', 'wheel', 'keydown', 'touchstart']
    for (const name of interrupt) window.addEventListener(name, interruptRestore, { passive: true })
    function save() {
      // The browser updates history before a router transition commits. A
      // reflow or focus jump during that gap belongs to the incoming entry.
      if ((history.state?.key ?? 'default') !== entry) return
      if (!document.querySelector('dialog[open]')) positions.set(key, window.scrollY)
    }
    window.addEventListener('scroll', save, { passive: true })
    save()
    if (positions.size > 60) positions.delete(positions.keys().next().value!)
    return () => {
      window.removeEventListener('scroll', save)
      for (const name of interrupt) window.removeEventListener(name, interruptRestore)
      window.clearTimeout(timer)
      cancelFocus()
      stop()
    }
  }, [pathname, key])
  return null
}
