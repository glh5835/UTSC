import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useResultMotion } from '../src/components/useResultMotion'

const react = vi.hoisted(() => ({
  target: { current: null as unknown },
  layout: vi.fn(),
}))
vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useLayoutEffect: react.layout,
  useRef: () => react.target,
}))

function fixture(reduce = false) {
  const cancel = vi.fn()
  const element = { animate: vi.fn(() => ({ cancel })) }
  const preference = { matches: reduce, addEventListener: vi.fn(), removeEventListener: vi.fn() }
  react.target.current = element
  const media = vi.fn(() => preference)
  vi.stubGlobal('matchMedia', media)
  return { cancel, element, preference, media }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  react.target.current = null
})

// Accepted demo archive SHA-256: 7a0d59c0716694e03941a38553e68f6241872d663752119aefe2a2566b4f55a0
describe('accepted in-place result motion', () => {
  it('uses the original ref and keyframes; cancels when motion preference changes or on cleanup', () => {
    const { cancel, element, preference, media } = fixture()
    const revision = { selected: 'original' }
    expect(useResultMotion(revision)).toBe(react.target)
    const [effect, dependencies] = react.layout.mock.calls[0]
    expect(dependencies).toEqual([revision])
    const cleanup = effect()
    expect(media).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
    expect(element.animate).toHaveBeenCalledExactlyOnceWith([
      { opacity: .55, translate: '0 5px' },
      { opacity: 1, translate: '0 0' },
    ], { duration: 190, easing: 'ease-out' })
    const [event, listener, options] = preference.addEventListener.mock.calls[0]
    expect(event).toBe('change')
    expect(options).toEqual({ once: true })
    listener()
    expect(cancel).toHaveBeenCalledTimes(1)
    cleanup()
    expect(preference.removeEventListener).toHaveBeenCalledWith('change', listener)
    expect(cancel).toHaveBeenCalledTimes(2)
  })

  it('does not animate in reduced-motion mode or without an attached result element', () => {
    const { element, preference } = fixture(true)
    useResultMotion('unchanged')
    expect(react.layout.mock.calls[0][0]()).toBeUndefined()
    expect(element.animate).not.toHaveBeenCalled()
    expect(preference.addEventListener).not.toHaveBeenCalled()
    react.target.current = null
    useResultMotion('new')
    expect(react.layout.mock.calls[1][0]()).toBeUndefined()
  })

  it.each([
    ['market/ComparePage.tsx', 'useResultMotion<HTMLDivElement>(rows)', '<div ref={results} className="compare-scroll mc-scroll" tabIndex={0} role="region"'],
    ['weekly/EventUpdatesPage.tsx', 'useResultMotion<HTMLDivElement>(bundle ? revision : null)', '<div ref={results} className="event-results">'],
    ['opportunities/OpportunitiesPage.tsx', 'useResultMotion<HTMLDivElement>(groups.length ? params.toString() : null)', '<div ref={results} className="catalog-list">'],
  ])('attaches the accepted motion to the existing result region on %s', (file, revision, region) => {
    const source = readFileSync(new URL('../src/features/' + file, import.meta.url), 'utf8')
    expect(source).toContain(revision)
    expect(source).toContain(region)
  })
})
