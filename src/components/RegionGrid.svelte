<script lang="ts">
  import { cellMean, type MapRow } from '../regions'
  let {
    current,
    position,
    min,
    max,
    change,
  }: {
    current: MapRow
    position: number
    min: number
    max: number
    change: (position: number) => void
  } = $props()
  const cell = (j: number) => current.points.slice(j * 4, j * 4 + 4)
</script>

<div class="map-grid">
  {#each Array(15) as _, j}
    {const points = $derived(cell(j))}
    {const mean = $derived(cellMean(points))}
    {const v = $derived(mean ?? (points.some(Boolean) ? '部分' : '—'))}
    {const mixed = $derived(new Set(points.flatMap((p) => (p ? [p.test.runKey] : []))).size > 1)}
    <button
      type="button"
      style:--intensity={mean === undefined ? 0 : (mean - min) / (max - min || 1)}
      onclick={() => change(j)}
      aria-label={'第' +
        (Math.floor(j / 5) + 1) +
        '行第' +
        ((j % 5) + 1) +
        '列 ' +
        v +
        (mixed ? ' 多批次' : '')}
      aria-pressed={j === position}
    >
      {v}{#if mixed}<sup>*</sup>{/if}
    </button>
  {/each}
</div>
