import { useLayoutEffect, useRef } from 'react'
import { formatPercent } from './stats'

export const percent = (rate: number) => rate ? formatPercent(rate) : '0%'

const size = (kind: string | undefined, rate: number): Keyframe =>
  kind === 'ring' ? { strokeDasharray: `${rate * 100} 100` } : { width: rate * 100 + '%' }

interface Place { rate: number; list: Element; left: number; top: number }

/**
 * Animates a ranking inside the returned element. Each `li[data-skill]` holds one
 * `data-grow` mark and one `data-rate` number.
 *
 * - First view, or a new `drawing`: every mark grows from zero once it is on screen.
 * - New `values`: marks and numbers go from their old value to the new one, and
 *   skills slide to their new place.
 *
 * Everything is rendered finished, so print and reduced motion show the final chart.
 */
export function useRanking<T extends HTMLElement>(drawing: number, values: string) {
  const target = useRef<T>(null)
  const last = useRef<{ drawing: number; values: string; width: number; places: Map<string, Place> } | null>(null)
  useLayoutEffect(() => {
    const root = target.current
    if (!root) return
    const rows = [...root.querySelectorAll<HTMLElement>('li[data-skill]')].map(element => {
      const number = element.querySelector<HTMLElement | SVGElement>('[data-rate]')!
      return {
        element, number, id: element.dataset.skill!, rate: Number(number.dataset.rate),
        mark: element.querySelector<HTMLElement | SVGElement>('[data-grow]')!,
      }
    })
    const before = last.current
    const width = root.clientWidth
    last.current = { drawing, values, width, places: new Map(rows.map(({ id, rate, element }) =>
      [id, { rate, list: element.parentElement!, left: element.offsetLeft, top: element.offsetTop }])) }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    if (reduced.matches || !root.animate || typeof IntersectionObserver === 'undefined') return

    const update = before !== null && before.drawing === drawing && before.values !== values
    const moves: Animation[] = []
    const growths = rows.map(({ element, number, mark, id, rate }) => {
      const old = update ? before.places.get(id) : undefined
      const from = old?.rate ?? 0
      if (update) {
        const here = last.current!.places.get(id)!
        // A skill that is new here, or moved between rings and bars, fades in at its place.
        const slides = old && old.list === here.list && before.width === width
        const frames = slides ? { translate: [`${old.left - here.left}px ${old.top - here.top}px`, '0 0'] } : { opacity: [0, 1] }
        moves.push(element.animate(frames, { duration: 800, delay: 200, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'backwards' }))
      }
      const growth = mark.animate([size(mark.dataset.grow, from), size(mark.dataset.grow, rate)],
        { duration: update ? 800 : 1000, delay: update ? 200 : 0, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' })
      if (!update) growth.pause()
      number.textContent = percent(from)
      return { element, number, growth, from, rate }
    })

    let frame = 0
    // The number follows its mark, so both always show the same value.
    const count = () => {
      for (const { number, growth, from, rate } of growths) {
        number.textContent = percent(from + (rate - from) * (growth.effect?.getComputedTiming().progress ?? 0))
      }
      if (growths.every(({ growth }) => growth.playState === 'finished')) finish()
      else frame = requestAnimationFrame(count)
    }
    const observer = new IntersectionObserver(entries => {
      entries.filter(entry => entry.isIntersecting).forEach((entry, order) => {
        observer.unobserve(entry.target)
        const { growth } = growths.find(({ element }) => element === entry.target)!
        growth.effect?.updateTiming({ delay: order * 90 })
        growth.play()
      })
    }, { threshold: .4 })
    const finish = () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', finish)
      removeEventListener('beforeprint', finish)
      moves.forEach(move => move.cancel())
      growths.forEach(({ number, growth }) => {
        growth.cancel()
        // Read again: a newer render may already have changed it.
        number.textContent = percent(Number(number.dataset.rate))
      })
    }
    if (!update) growths.forEach(({ element }) => observer.observe(element))
    frame = requestAnimationFrame(count)
    reduced.addEventListener('change', finish)
    addEventListener('beforeprint', finish)
    return finish
  }, [drawing, values])
  return target
}
