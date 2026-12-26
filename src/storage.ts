import { catalog, combine } from './library'
import type { Video } from './schema'

export function read<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem('qc-' + key)
    if (!s) return fallback
    const value = JSON.parse(s)
    if (Array.isArray(fallback)) return Array.isArray(value) ? (value as T) : fallback
    return typeof value === typeof fallback ? value : fallback
  } catch {
    return fallback
  }
}
export function persist(key: string, value: unknown) {
  try {
    localStorage.setItem('qc-' + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
export type Shared = { entries: Video[]; enabled: boolean }
export async function sharedData(originals: Video[]): Promise<Shared> {
  const response = await fetch('./api/records', { cache: 'no-store' })
  if (response.status === 404 || !response.headers.get('content-type')?.includes('application/json'))
    return { entries: [], enabled: false }
  if (!response.ok) throw Error('共享库读取失败')
  const data = await response.json()
  if (!Array.isArray(data.entries)) throw Error('共享数据格式有误')
  if (data.entries.length) catalog(combine([...originals, ...data.entries]))
  return data
}
export function localWith(originals: Video[], shared: Video[]) {
  const own = read<Video[]>('records', [])
  const additions: Video[] = [],
    rejected: Video[] = []
  for (const raw of own) {
    try {
      catalog(combine([...originals, ...shared, ...additions, raw]))
      additions.push(raw)
    } catch {
      rejected.push(raw)
    }
  }
  return { additions, rejected }
}
