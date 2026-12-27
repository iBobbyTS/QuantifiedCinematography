// In-page selections are stored after #, keeping links portable on static hosts.
// A field or point is identified by its label, never by its order in the current data.
export function reportView(hash: string, replace: (href: string) => void) {
  const sep = hash.indexOf('?')
  const base = sep < 0 ? hash : hash.slice(0, sep)
  const params = new URLSearchParams(sep < 0 ? '' : hash.slice(sep + 1))
  function update(
    fields: Record<string, string | undefined>,
    reset: 'filters' | 'plot' | 'line' | '' = '',
  ) {
    const next = new URLSearchParams(params)
    if (reset) {
      for (const key of [...next.keys()]) {
        if (
          (reset === 'filters' && (key.startsWith('f.') || key === 'cri')) ||
          (reset !== 'line' && (key === 'axis' || key === 'solo')) ||
          key === 'line' ||
          key === 'point'
        )
          next.delete(key)
      }
    }
    for (const [key, value] of Object.entries(fields)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    const target = base + (next.size ? '?' + next.toString() : '')
    if (target !== hash) replace(target)
  }
  return { params, update, hash }
}
export type ReportView = ReturnType<typeof reportView>
