export function downloadPlans(data: string, all = false) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = (all ? 'UTSC-plans-' : 'UTSC-plan-') + new Date().toISOString().slice(0, 19).replaceAll(':', '-') + '.json'
    document.body.append(link)
    link.click()
    link.remove()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
}
