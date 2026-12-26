import type { Category } from '../schema'
export type Query = {
  category: Category | ''
  brand: string
  metric: string
  order: 'latest' | 'oldest' | 'name' | 'high' | 'low'
  q: string
}
export const clean: Query = { category: '', brand: '', metric: '', order: 'latest', q: '' }
