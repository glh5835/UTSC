import type { DataVersionConfig } from '../../data/sources'
import { parseBoundedJSON, type EditionTarget } from './eventEdition'

export type LivePin = NonNullable<DataVersionConfig['eventEditionLivePin']>
export type ReceiptStatus = 'checking' | 'current' | 'outdated' | 'unavailable'
const version = /^[1-9]\d*\.\d+\.\d+$/
const sha40 = /^[a-f0-9]{40}$/
const sha64 = /^[a-f0-9]{64}$/
const matches = (value: unknown, pattern: RegExp) => typeof value === 'string' && pattern.test(value)

/** Compare the active website deployment receipt with the compiled live pin.
 * Do NOT compare the latest deployment to a historical edition's source pin. */
export function compareLiveEditionReceipt(receipt: unknown, target: EditionTarget, pin: LivePin): ReceiptStatus {
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return 'unavailable'
  const row = receipt as Record<string, unknown>
  if (row.target !== target || !matches(row.codeCommit,sha40) || !matches(row.datasetVersion,version) ||
      !matches(row.contractCommit,sha40) || !matches(row.bundleSha256,sha64) ||
      !matches(row.inventorySha256,sha64)) return 'unavailable'
  return row.datasetVersion === pin.datasetVersion && row.contractCommit === pin.contractCommit &&
    row.bundleSha256 === pin.bundleSha256 && row.inventorySha256 === pin.inventorySha256 ? 'current' : 'outdated'
}

export async function checkLiveEditionReceipt(target: EditionTarget, pin: LivePin,
  signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<ReceiptStatus> {
  try {
    // Sole trusted same-origin deployment receipt, with no user/session access.
    const response = await fetcher('/deployment.json', {
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal,
      headers: { Accept: 'application/json' },
    })
    if (response.status !== 200 || response.redirected ||
        !/^application\/json(?:\s*;|$)/i.test(response.headers.get('Content-Type') ?? '') ||
        Number(response.headers.get('Content-Length')) > 64 * 1024) {
      await response.body?.cancel().catch(() => {})
      return 'unavailable'
    }
    return compareLiveEditionReceipt(await parseBoundedJSON(response,64 * 1024),target,pin)
  } catch { return 'unavailable' }
}
