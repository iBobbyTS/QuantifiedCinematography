import url from '../.generated/catalog.json?url'
import type { Video } from './schema.ts'
export type Pack = { videos: Video[]; featured: { id: string; bvid: string }[] }
export async function loadPack(): Promise<Pack> {
  const response = await fetch(url)
  if (!response.ok) throw Error('数据包读取失败')
  const pack = await response.json()
  if (!Array.isArray(pack.videos) || !pack.videos.length || !Array.isArray(pack.featured))
    throw Error('数据包格式有误')
  return pack
}
