import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom'

export function useCatalogParams() {
  const { search, state } = useLocation()
  const navigationType = useNavigationType()
  const [, navigate] = useSearchParams()
  const owner = useId()
  const [params, setParams] = useState(() => new URLSearchParams(search))
  const latest = useRef(params)

  useEffect(() => {
    // Router updates can lag behind typing. The local input already reflects our
    // writes. Back/forward and navigation from other components still take effect.
    if (navigationType !== 'POP' && state?.catalogFilterOwner === owner) return
    const next = new URLSearchParams(search)
    latest.current = next
    setParams(next)
  }, [navigationType, owner, search, state])

  function update(change: (next: URLSearchParams) => URLSearchParams | void, replace = false) {
    const draft = new URLSearchParams(latest.current)
    const next = change(draft) ?? draft
    latest.current = next
    setParams(next)
    navigate(next, { replace, state: { ...state, catalogFilterOwner: owner } })
  }

  return { params, update }
}
