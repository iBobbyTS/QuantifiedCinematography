<script lang="ts">
  import { regionReading, sides, type MapRow } from '../regions'
  let {
    current,
    position,
    direction,
    min,
    max,
    change,
  }: {
    current: MapRow
    position: number
    direction: number
    min: number
    max: number
    change: (position: number) => void
  } = $props()
  const cell = (j: number) => current.points.slice(j * 4, j * 4 + 4)
</script>

<div class="map-grid">
  {#each Array(15) as _, j}
    {const points = $derived(cell(j))}
    {const point = $derived(regionReading(current, j, direction))}
    {const v = $derived(point?.value ?? '—')}
    {const mixed = $derived(new Set(points.flatMap((p) => (p ? [p.test.runKey] : []))).size > 1)}
    <button
      type="button"
      class={{ 'empty-point': !point }}
      style:--intensity={point ? (point.value - min) / (max - min || 1) : 0}
      onclick={() => change(j)}
      aria-label={'第' +
        (Math.floor(j / 5) + 1) +
        '行第' +
        ((j % 5) + 1) +
        '列 ' +
        sides[direction] +
        ' ' +
        v +
        (mixed ? ' 多批次' : '')}
      aria-pressed={j === position}
    >
      {v}{#if mixed}<sup>*</sup>{/if}
    </button>
  {/each}
</div>

<style>
  .map-grid button.empty-point {
    background: var(--bg);
    color: var(--muted);
    text-shadow: none;
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .map-grid button.empty-point[aria-pressed='true'] {
    border-color: var(--accent);
  }
</style>
