/** Keep the same-tab, same-identity save boundary across approved 2.0 snapshots.
 * Never mix synthetic/legacy fixtures, accounts or future versions. An explicit
 * empty array in the current version is authoritative (including after unsave).
 */
const prefix = 'utsc.overview.tab.'
const pattern = /^(.*)\.(2\.0\.(\d+))$/
const decode = (raw: string | null): string[] => {
  if (raw === null) return []
  const value: unknown = JSON.parse(raw)
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : []
}
export function readTabSnapshotSaves(storage: Pick<Storage,'getItem'|'key'|'length'>, scopeVersion: string): string[] {
  const current = storage.getItem(prefix + scopeVersion)
  if (current !== null) return decode(current)
  const match = pattern.exec(scopeVersion)
  if (!match) return []
  const [, scope,, stamp] = match
  let previous: {stamp: bigint; key: string} | undefined
  for (let i=0;i<storage.length;i++) {
    const key = storage.key(i)
    if (!key?.startsWith(prefix)) continue
    const candidate = pattern.exec(key.slice(prefix.length))
    if (!candidate || candidate[1] !== scope) continue
    const n = BigInt(candidate[3])
    if (n < BigInt(stamp) && (!previous || n > previous.stamp)) previous = {stamp:n,key}
  }
  return previous ? decode(storage.getItem(previous.key)) : []
}
