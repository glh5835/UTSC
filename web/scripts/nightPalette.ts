import type { Plugin } from 'postcss'

// The older feature styles mix literal colours with local tokens. Associate
// their declarations with a small set of night roles once at build time.
// Original values remain the CSS fallbacks for day mode and printing.
export function nightColor(property: string, value: string) {
  const surface = /^(?:background(?:-color)?|--.*(?:paper|panel|bg))$/.test(property)
  const line = /^(?:border(?:-[a-z-]+)?|--.*line)$/.test(property)
  const text = property === 'color' || property.startsWith('--')
  if ((!surface && !line && !text) || property.startsWith('--night-') || value.includes('var(--night-')) return value
  const token = (name: string, original: string) => 'var(--night-' + name + ', ' + original + ')'
  if (surface && /^var\(--(accent|planner-blue|dc-navy|dc-blue|pc-blue|ov-blue)\)$/.test(value)) return token('action', value)
  if (value.includes('(')) return value
  return value.replace(/#[a-f0-9]{6}\b|#[a-f0-9]{3}\b|\bwhite\b/gi, raw => {
    let hex = raw === 'white' ? 'ffffff' : raw.slice(1)
    if (hex.length === 3) hex = Array.from(hex, c => c + c).join('')
    const [r, g, b] = [0, 2, 4].map(n => parseInt(hex.slice(n, n + 2), 16))
    const shade = (r + g * 2 + b) / 4
    if (line) return shade > 148 ? token('line', raw) : raw
    const tone = r > b + 12 ? (r > g + 28 && g <= b + 8 ? 'red' : 'amber')
      : g > r + 8 && g >= b ? 'green'
      : b > g + 10 && r > g + 1 ? 'purple' : 'blue'
    if (surface) {
      if (property === '--paper') return token('paper', raw)
      if (shade > 251) return token('panel', raw)
      if (shade < 150) return raw
      return token(Math.max(r,g,b) - Math.min(r,g,b) < 13 ? 'layer' : tone + '-bg', raw)
    }
    if (shade > 224) return raw
    const neutral = Math.max(r,g,b) - Math.min(r,g,b) < 58
    return token(neutral ? (shade < 70 ? 'ink' : 'muted') : tone, raw)
  })
}

export const nightPalette: Plugin = {
  postcssPlugin: 'utsc-night-palette',
  Once(root) {
    root.walkDecls(decl => {
      if (!decl.source?.input.file?.replaceAll('\\', '/').includes('/src/')) return
      decl.value = nightColor(decl.prop, decl.value)
    })
  },
}
