import Camera from '@lucide/svelte/icons/camera'
import Aperture from '@lucide/svelte/icons/aperture'
import Lightbulb from '@lucide/svelte/icons/lightbulb'
import Smartphone from '@lucide/svelte/icons/smartphone'
import { metrics } from '../metrics'
export const icons = { camera: Camera, lens: Aperture, light: Lightbulb, phone: Smartphone }
export type Selection = { selected: string[]; toggle: (id: string) => void }
export function download(name: string, data: string) {
  const a = document.createElement('a')
  const type = name.endsWith('json') ? 'application/json' : 'text/csv;charset=utf-8'
  const url = URL.createObjectURL(new Blob([data], { type }))
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function valuesLabel(id: string) {
  return id === 'snr2' ? '动态范围 · SNR 2' : id === 'snr1' ? '动态范围 · SNR 1' : metrics[id].short
}
