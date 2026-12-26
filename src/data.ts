import { combine } from './library.ts'
const files = import.meta.glob('./data/videos/*.json', { eager: true, import: 'default' })
export const originals = combine(Object.values(files))
export const featured = [
  { id: 'sigma-fp2', bvid: 'BV1UcUCz3EMc' },
  { id: 'nisi-t1-prime-50', bvid: 'BV1rDaw6ZEt6' },
  { id: 'aputure-storm-cs32', bvid: 'BV1Pvba66E5G' },
  { id: 'oppo-find-x10-pro-max', bvid: 'BV1yVnm6hEhz' },
]
