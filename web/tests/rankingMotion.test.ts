import { afterEach, describe, expect, it, vi } from 'vitest'
import { percent, useRanking } from '../src/features/market/useRanking'

const hooks = vi.hoisted(() => ({ useRef: vi.fn(), useLayoutEffect: vi.fn() }))
vi.mock('react', () => hooks)

class MarkAnimation {
  playState: AnimationPlayState = 'running'
  progress = 0
  onfinish: (() => void) | null = null
  effect = { updateTiming: vi.fn(), getComputedTiming: vi.fn(() => ({ progress: this.progress })) }
  pause = vi.fn(() => { this.playState = 'paused' })
  play = vi.fn(() => { this.playState = 'running' })
  cancel = vi.fn(() => { this.playState = 'idle' })
  finish() {
    this.playState = 'finished'
    this.progress = 1
    this.onfinish?.()
  }
}

function skill(id: string, rate: number, grow = 'bar') {
  let text = percent(rate)
  const writes: string[] = []
  const number = {
    dataset: { rate: String(rate) },
    get textContent() { return text },
    set textContent(value: string) { writes.push(value); text = value },
  }
  const mark = { dataset: { grow }, animate: vi.fn(() => new MarkAnimation()) }
  const element = {
    dataset: { skill: id }, parentElement: {}, offsetTop: 0, offsetLeft: 0,
    querySelector: (selector: string) => selector === '[data-rate]' ? number : mark,
    animate: vi.fn(() => new MarkAnimation()),
  }
  return { element, mark, number, writes, get growth() { return mark.animate.mock.results.at(-1)!.value } }
}

type Skill = ReturnType<typeof skill>
function chart(rows: Skill[]) {
  const root = { clientWidth: 800, animate: vi.fn(), querySelectorAll: () => rows.map(row => row.element) }
  const last = { current: null }
  const reduced = Object.assign(new EventTarget(), { matches: false })
  const window = new EventTarget()
  vi.stubGlobal('matchMedia', () => reduced)
  vi.stubGlobal('addEventListener', window.addEventListener.bind(window))
  vi.stubGlobal('removeEventListener', window.removeEventListener.bind(window))
  let notify: (entries: { target: Skill['element']; isIntersecting: boolean }[]) => void
  const observer = { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() }
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof notify) { notify = callback; return observer }
  })
  let id = 0
  const frames = new Map<number, () => void>()
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => { frames.set(id, callback); return id++ })
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key))
  return {
    root, reduced, window, observer, frames,
    draw(drawing = 1, values = 'first') {
      hooks.useRef.mockReturnValueOnce({ current: root }).mockReturnValueOnce(last)
      useRanking(drawing, values)
      return hooks.useLayoutEffect.mock.calls.at(-1)![0]() as (() => void) | undefined
    },
    intersect(isIntersecting: boolean, ...items: Skill[]) {
      notify(items.map(({ element }) => ({ target: element, isIntersecting })))
    },
    tick() {
      const callbacks = [...frames.values()]
      frames.clear()
      callbacks.forEach(run => run())
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('ranking animation frame scheduling', () => {
  it('sleeps before and between scroll batches and only writes new displayed percentages', () => {
    const first = skill('a', .8, 'ring'), second = skill('b', .5), later = skill('c', .2)
    const { draw, frames, intersect, tick, observer } = chart([first, second, later])
    draw()
    expect(first.mark.animate).toHaveBeenCalledWith([{ strokeDasharray: '0 100' }, { strokeDasharray: '80 100' }],
      { duration: 1000, delay: 0, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' })
    intersect(false, later)
    expect(frames.size).toBe(0)
    intersect(true, first, second)
    expect(first.growth.effect.updateTiming).toHaveBeenCalledExactlyOnceWith({ delay: 0 })
    expect(second.growth.effect.updateTiming).toHaveBeenCalledExactlyOnceWith({ delay: 90 })
    expect(frames.size).toBe(1)
    tick()
    first.growth.progress = .5
    tick()
    first.growth.progress = .50001
    tick()
    expect(first.writes).toEqual(['0%', '40.0%'])
    expect(second.writes).toEqual(['0%'])
    expect(later.growth.effect.getComputedTiming).not.toHaveBeenCalled()
    first.growth.finish()
    tick()
    second.growth.finish()
    expect(frames.size).toBe(0)
    expect(observer.disconnect).not.toHaveBeenCalled()
    intersect(true, later)
    expect(later.growth.effect.updateTiming).toHaveBeenCalledExactlyOnceWith({ delay: 0 })
    expect(frames.size).toBe(1)
    later.growth.finish()
    expect(first.writes).toEqual(['0%', '40.0%', '80.0%'])
    expect(observer.disconnect).toHaveBeenCalledOnce()
    expect(frames.size).toBe(0)
  })

  it('stops sampling on exit, resumes the same timeline and settles offscreen', () => {
    const row = skill('a', .75)
    const { draw, intersect, frames, tick } = chart([row])
    draw()
    intersect(true, row)
    intersect(false, row)
    expect(frames.size).toBe(0)
    row.growth.progress = .6
    intersect(true, row)
    tick()
    expect(row.number.textContent).toBe('45.0%')
    expect(row.growth.play).toHaveBeenCalledOnce()
    expect(row.growth.effect.updateTiming).toHaveBeenCalledOnce()
    intersect(false, row)
    row.growth.finish()
    expect(row.number.textContent).toBe('75.0%')
    expect(frames.size).toBe(0)
  })

  it('keeps update timings and uses the prior positions, lists and values without restarting on entry', () => {
    const a = skill('a', .8), b = skill('b', .4, 'ring')
    const view = chart([a, b])
    view.draw()?.()
    a.element.offsetTop = 42
    a.number.dataset.rate = '.5'
    b.element.parentElement = {}
    b.mark.dataset.grow = 'bar'
    const cleanup = view.draw(1, 'changed')!
    const timing = { duration: 800, delay: 200, easing: 'cubic-bezier(.4, 0, .2, 1)' }
    expect(a.element.animate).toHaveBeenCalledWith({ translate: ['0px -42px', '0 0'] }, { ...timing, fill: 'backwards' })
    expect(b.element.animate).toHaveBeenCalledWith({ opacity: [0, 1] }, { ...timing, fill: 'backwards' })
    expect(a.mark.animate).toHaveBeenLastCalledWith([{ width: '80%' }, { width: '50%' }], { ...timing, fill: 'both' })
    view.intersect(true, b)
    expect(view.frames.size).toBe(0)
    view.intersect(true, a)
    expect(a.growth.pause).not.toHaveBeenCalled()
    expect(a.growth.play).not.toHaveBeenCalled()
    expect(a.growth.effect.updateTiming).not.toHaveBeenCalled()
    a.growth.progress = .5
    view.tick()
    expect(a.number.textContent).toBe('65.0%')
    cleanup()
    expect(a.element.animate.mock.results[0].value.cancel).toHaveBeenCalledOnce()
    expect(a.number.textContent).toBe('50.0%')
    view.draw(2, 'changed')?.()
    expect(a.mark.animate).toHaveBeenLastCalledWith([{ width: '0%' }, { width: '50%' }], expect.objectContaining({ duration: 1000 }))
  })

  it.each(['beforeprint', 'change', 'cleanup'])('restores the latest DOM values on %s and ignores queued callbacks', event => {
    const a = skill('a', .75), b = skill('b', .3)
    const { draw, intersect, frames, reduced, window, observer } = chart([a, b])
    const cleanup = draw()!
    intersect(true, a)
    const late = a.growth.onfinish!
    a.number.dataset.rate = '.25'
    if (event === 'cleanup') cleanup()
    else (event === 'change' ? reduced : window).dispatchEvent(new Event(event))
    expect(a.number.textContent).toBe('25.0%')
    expect(b.number.textContent).toBe('30.0%')
    intersect(true, a, b)
    late()
    cleanup()
    expect(observer.disconnect).toHaveBeenCalledOnce()
    expect(a.growth.cancel).toHaveBeenCalledOnce()
    expect(b.growth.play).not.toHaveBeenCalled()
    expect(frames.size).toBe(0)
  })

  it.each(['reduced', 'no observer', 'no animations', 'empty'])('leaves the rendered chart alone for %s', mode => {
    const row = skill('a', .25)
    const view = chart(mode === 'empty' ? [] : [row])
    if (mode === 'reduced') view.reduced.matches = true
    if (mode === 'no observer') vi.stubGlobal('IntersectionObserver', undefined)
    if (mode === 'no animations') Object.assign(view.root, { animate: undefined })
    expect(view.draw()).toBeUndefined()
    expect(row.mark.animate).not.toHaveBeenCalled()
    expect(row.writes).toEqual([])
    expect(view.frames.size).toBe(0)
  })
})
