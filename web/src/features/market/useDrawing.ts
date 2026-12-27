import { useLayoutEffect, useRef } from 'react'

const ease = (t: number) => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
const overshoot = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2

/** Returns a function that shows one mark at progress 0–1, and one that puts it back as rendered. */
function mark(element: SVGElement | HTMLElement): [(t: number) => void, () => void] {
  if (element.dataset.draw === 'line') {
    const path = element as SVGPathElement
    const pen = path.dataset.pen === undefined ? null : path.nextElementSibling as SVGCircleElement
    return [t => {
      // Read each time: a resize redraws the path while the line is still moving.
      const length = path.getTotalLength(), done = length * ease(t)
      path.style.strokeDasharray = `${length} ${length + 20}`
      path.style.strokeDashoffset = String(length - done)
      path.style.visibility = t > 0 ? '' : 'hidden'
      if (!pen) return
      const { x, y } = path.getPointAtLength(done)
      pen.style.transform = `translate(${x}px, ${y}px)`
      pen.style.visibility = t > 0 && t < 1 ? 'visible' : ''
    }, () => { path.removeAttribute('style'); pen?.removeAttribute('style') }]
  }
  if (element.dataset.draw === 'dot') return [
    t => { element.style.scale = String(Math.max(0, overshoot(t))) },
    () => { element.style.scale = '' },
  ]
  return [t => { element.style.opacity = String(t) }, () => { element.style.opacity = '' }]
}

/**
 * Draws every `data-draw` mark inside the returned element, again whenever
 * `drawing` changes. Marks are rendered finished, so print, reduced motion and
 * browsers without IntersectionObserver simply keep the complete chart.
 */
export function useDrawing<T extends HTMLElement>(drawing: string) {
  const target = useRef<T>(null)
  useLayoutEffect(() => {
    const root = target.current
    if (!root || typeof IntersectionObserver === 'undefined') return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    if (reduced.matches) return
    const marks = [...root.querySelectorAll<SVGElement | HTMLElement>('[data-draw]')].map(element => {
      const [show, restore] = mark(element)
      return { show, restore, at: Number(element.dataset.at), time: Number(element.dataset.for) }
    })
    const end = Math.max(0, ...marks.map(item => item.at + item.time))
    let frame = 0
    const finish = () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', finish)
      removeEventListener('beforeprint', finish)
      marks.forEach(item => item.restore())
    }
    // Drawing waits until the chart is on screen, so nobody scrolls down to a finished one.
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      const start = performance.now()
      const step = (now: number) => {
        const time = now - start
        if (time >= end) { finish(); return }
        marks.forEach(item => item.show(Math.min(1, Math.max(0, (time - item.at) / item.time))))
        frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }, { threshold: .15 })
    marks.forEach(item => item.show(0))
    observer.observe(root)
    reduced.addEventListener('change', finish)
    addEventListener('beforeprint', finish)
    return finish
  }, [drawing])
  return target
}
