/** Public evidence and registration URLs shared across site recommendations. */
export function sourceLink(raw: string | null) {
  if (!raw) return null
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.') ||
      /(?:^|\.)(invalid|localhost|test|example|local|example\.(com|net|org))$|^\d+\./i.test(u.hostname)) return null
    return u.href
  } catch { return null }
}
