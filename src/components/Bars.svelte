<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import type { Test } from '../schema'
  import { readingSource, condition, timestamp } from '../library'
  import { durationLabel, formatValue, metrics } from '../metrics'
  import Track from './Track.svelte'
  import Source from './Source.svelte'
  import ReadingNote from './ReadingNote.svelte'
  let { rows, metric }: { rows: Test[]; metric: string } = $props()
  let m = $derived(metrics[metric])
  let vals = $derived(rows.map((t) => t.values[metric]))
  let low = $derived(Math.min(0, ...vals))
  let high = $derived(Math.max(0, ...vals))
</script>

<div class="plots">
  {#each rows as t, i}
    {const n = $derived(vals[i])}
    <div class="plot">
      <div class="row-label">
        <strong>{t.label}</strong>
        {#if t.conditions}<small>{condition(t)}</small>{/if}
        <ReadingNote test={t} />
        {#if t.kind === 'voice' || t.kind === 'subtitle'}<small>
            {t.kind === 'voice' ? '原片口播' : '画面字幕'}
          </small>{/if}
      </div>
      <Track value={n} {low} {high} />
      <Source class="plot-value" {...readingSource(t)} desc={m.name + ' ' + t.label}>
        {formatValue(n, m.unit)} <small>{m.unit}</small>
        {#if durationLabel(m.unit, n)}<small class="duration-label">
            {durationLabel(m.unit, n)}
          </small>{/if}
      </Source>
      <Source class="origin" {...readingSource(t)}>
        <span>{t.date} {t.measuredOn ? '实测' : '发布'}</span><b>
          {timestamp(t.at)}<ArrowUpRight size={14} />
        </b>
      </Source>
    </div>
  {/each}
</div>
