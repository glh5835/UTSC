import { describe, expect, it } from 'vitest'
import { createMarketReturnFocus } from '../src/components/marketReturnFocus'

const home = { pathname: '/', search: '', hash: '', key: 'default' }
const market = { pathname: '/market', search: '', hash: '', key: 'market-key' }
const ordinary = { button: 0, defaultPrevented: false, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }

describe('home market return focus token', () => {
  it('matches only the recorded history entry on a market-to-home POP, including repeat Back', () => {
    const focus = createMarketReturnFocus()
    expect(focus.matches(home, 0, market, 1, 'POP')).toBe(false)
    focus.remember(home, 0, ordinary, '')
    expect(focus.matches(home, 0, market, 1, 'POP')).toBe(false)
    focus.observe(home, 0, market, 1, 'PUSH')
    expect(focus.matches(home, 0, market, 1, 'POP')).toBe(true)
    // Market filter replacement may change its key but not its history index.
    expect(focus.matches(home, 0, {...market, key: 'replacement', search: '?role=data_analyst'}, 1, 'POP')).toBe(true)
    for (const other of [{...home, key: 'different'}, {...home, search: '?other=1'}, {...home, hash: '#other'}, {...home, pathname: '/market'}])
      expect(focus.matches(other, 0, market, 1, 'POP')).toBe(false)
    expect(focus.matches(home, 1, market, 1, 'POP')).toBe(false)
    expect(focus.matches(home, 0, market, 2, 'POP')).toBe(false)
    expect(focus.matches(home, 0, home, 1, 'POP')).toBe(false)
    expect(focus.matches(home, 0, {...market, pathname: '/resources'}, 1, 'POP')).toBe(false)
    expect(focus.matches(home, 0, market, 1, 'PUSH')).toBe(false)
    expect(focus.matches(home, 0, market, 1, 'REPLACE')).toBe(false)
    // Forward is POP, not a new activation; the same history pair remains valid.
    focus.observe(home, 0, market, 1, 'POP')
    expect(focus.matches(home, 0, market, 1, 'POP')).toBe(true)
    // A later dock/menu navigation from the same Home entry must not recycle it.
    focus.observe(home, 0, {...market, key: 'new-market'}, 1, 'PUSH')
    expect(focus.matches(home, 0, market, 1, 'POP')).toBe(false)
  })

  it('ignores prevented, alternate-button, modifier and new-window activations', () => {
    for (const event of [{...ordinary, defaultPrevented: true}, {...ordinary, button: 1}, {...ordinary, metaKey: true},
      {...ordinary, ctrlKey: true}, {...ordinary, shiftKey: true}, {...ordinary, altKey: true}]) {
      const focus = createMarketReturnFocus()
      focus.remember(home, 0, event, '')
      focus.observe(home, 0, market, 1, 'PUSH')
      expect(focus.matches(home, 0, market, 1, 'POP')).toBe(false)
    }
    const focus = createMarketReturnFocus()
    focus.remember(home, 0, ordinary, '_blank')
    focus.remember(home, undefined, ordinary, '')
    focus.remember({...home, pathname: '/market'}, 0, ordinary, '')
    focus.observe(home, 0, market, 1, 'PUSH')
    expect(focus.matches(home, 0, market, 1, 'POP')).toBe(false)
    focus.remember(home, 0, ordinary, '_self')
    focus.observe(home, 0, market, 1, 'PUSH')
    expect(focus.matches(home, 0, market, 1, 'POP')).toBe(true)
  })

  it('bounds tokens in memory and distinguishes repeated default history keys', () => {
    const focus = createMarketReturnFocus()
    for (let i = 0; i <= 60; i++) {
      focus.remember(home, i, ordinary, '')
      focus.observe(home, i, market, i + 1, 'PUSH')
    }
    expect(focus.matches(home, 0, market, 1, 'POP')).toBe(false)
    expect(focus.matches(home, 1, market, 2, 'POP')).toBe(true)
    expect(focus.matches(home, 60, market, 61, 'POP')).toBe(true)
  })
})
