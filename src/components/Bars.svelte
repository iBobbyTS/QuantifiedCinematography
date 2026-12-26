<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import type { Test } from '../schema'
  import { condition, timestamp } from '../library'
  import { formatValue, metrics } from '../metrics'
  import Source from './Source.svelte'
  import ReadingNote from './ReadingNote.svelte'
  let { rows, metric }: { rows: Test[]; metric: string } = $props()
  let m = $derived(metrics[metric])
  let vals = $derived(rows.map((t) => t.values[metric]))
  let low = $derived(Math.min(0, ...vals))
  let high = $derived(Math.max(0, ...vals))
  let span = $derived(high - low || 1)
</script>

<div class="plots">
  {#each rows as t, i}
    {const n = $derived(vals[i])}
    <div class="plot">
      <div class="row-label">
        <strong>{t.label}</strong>
        {#if t.conditions}<small>{condition(t)}</small>{/if}
        <ReadingNote test={t} />
        {#if t.kind !== 'chart'}<small>{t.kind === 'voice' ? '原片口播' : '画面字幕'}</small>{/if}
      </div>
      <div class="track" aria-hidden="true">
        <span
          style:left={(100 * (Math.min(n, 0) - low)) / span + '%'}
          style:width={(100 * Math.abs(n)) / span + '%'}
        ></span>
        {#if low < 0}<i style:left={(-100 * low) / span + '%'}></i>{/if}
      </div>
      <Source class="plot-value" at={t.at} source={t.source} desc={m.name + ' ' + t.label}>
        {formatValue(n)} <small>{m.unit}</small>
      </Source>
      <Source class="origin" at={t.at} source={t.source}>
        <span>{t.date} {t.measuredOn ? '实测' : '发布'}</span><b>
          {timestamp(t.at)}<ArrowUpRight size={14} />
        </b>
      </Source>
    </div>
  {/each}
</div>
