/** Ranges are calculated after filtering and grouping. The end offset is exclusive. */
export function catalogRange(params: URLSearchParams, total: number, size: number) {
  const pages = Math.max(1, Math.ceil(total / size))
  const raw = params.get('page') ?? ''
  const requested = /^[1-9]\d*$/.test(raw) ? Number(raw) : 1
  const page = Number.isSafeInteger(requested) ? Math.min(requested, pages) : 1
  const start = (page - 1) * size
  return { page, pages, total, start, end: Math.min(start + size, total) }
}

export function setCatalogPage(params: URLSearchParams, page: number) {
  if (page === 1) params.delete('page')
  else params.set('page', String(page))
}

/** Keep the first, last and adjacent pages visible as the catalog grows. */
export function pageLinks(page: number, pages: number) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const first = Math.min(pages - 3, Math.max(2, page - 1))
  return [1, ...(first > 2 ? [0] : []), first, first + 1, first + 2,
    ...(first + 2 < pages - 1 ? [0] : []), pages]
}

export function chooseCategory(selected: string[], value: string, multiple = false) {
  if (!value) return []
  if (!multiple) return [value]
  return selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value]
}
