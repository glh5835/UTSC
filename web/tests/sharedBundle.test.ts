import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ValidateFunction } from 'ajv'
import { loadSharedBundle } from '../src/features/market/useMarketBundle'
import { BundleFetchError } from '../src/data/validation'

const validator = () => vi.fn(() => true) as unknown as ValidateFunction
afterEach(() => vi.unstubAllGlobals())

describe('simultaneous home and event update requests', () => {
  it('shares an in-flight request only for the same URL and schema validator', async () => {
    const fetch = vi.fn(async () => new Response('invalid json'))
    vi.stubGlobal('fetch', fetch)
    const validate = validator()
    const request = loadSharedBundle('/approved', validate)
    expect(loadSharedBundle('/approved', validate)).toBe(request)
    const differentSchema = loadSharedBundle('/approved', validator())
    const differentBundle = loadSharedBundle('/other', validate)
    expect(fetch).toHaveBeenCalledTimes(3)
    for (const result of await Promise.all([request, differentSchema, differentBundle])) {
      expect(result.status).toBe('rejected')
    }
    await loadSharedBundle('/approved', validate)
    expect(fetch).toHaveBeenCalledTimes(4)
  })

  it('retries after a network failure without retaining a rejected promise', async () => {
    const fetch = vi.fn().mockRejectedValueOnce(Error('unavailable')).mockResolvedValueOnce(new Response('invalid json'))
    vi.stubGlobal('fetch', fetch)
    const validate = validator()
    await expect(loadSharedBundle('/activities', validate)).rejects.toBeInstanceOf(BundleFetchError)
    await expect(loadSharedBundle('/activities', validate)).resolves.toMatchObject({ status: 'rejected' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
