import { describe, expect, it, vi } from 'vitest'
import { closeOverlayLink } from '../src/components/overlayNavigation'

function click(overrides = {}) {
  return { button: 0, metaKey: false, ctrlKey: false, shiftKey: false,
    altKey: false, defaultPrevented: false, preventDefault: vi.fn(), ...overrides }
}

describe('overlay navigation', () => {
  it('dismisses a plain click on the exact route without replacing its history marker', () => {
    const event = click(), close = vi.fn()
    closeOverlayLink(event, '/market', '/market', close)
    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
    expect(event.preventDefault.mock.invocationCallOrder[0]).toBeLessThan(close.mock.invocationCallOrder[0])
  })

  it.each([
    ['/market', '/resources'],
    ['/market?from=2026-12-21&to=2026-12-27', '/market'],
    ['/market', '/market?from=2026-12-21&to=2026-12-27'],
  ])('preserves normal router navigation from %s to %s', (current, destination) => {
    const event = click(), close = vi.fn()
    closeOverlayLink(event, current, destination, close)
    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledOnce()
  })

  it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true },
    { button: 1 }, { defaultPrevented: true }])('does not intercept modified or already prevented clicks: %j', overrides => {
    const event = click(overrides), close = vi.fn()
    closeOverlayLink(event, '/market', '/market', close)
    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledOnce()
  })
})
