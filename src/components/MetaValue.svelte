<script lang="ts">
  import type { Test } from '../schema'
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import { metrics, formatValue } from '../metrics'
  import { readingSource, condition } from '../library'
  import { valuesLabel } from './shared'
  import Source from './Source.svelte'
  let { id, test, latest }: { id: string; test: Test; latest?: string } = $props()
</script>

<Source
  {...readingSource(test)}
  class="readout"
  desc={test.label + ' ' + condition(test) + ' ' + test.date}
>
  <span>{valuesLabel(id)}<ArrowUpRight size={12} /></span>
  <strong>{formatValue(test.values[id], metrics[id].unit)}<small>{metrics[id].unit}</small></strong>
  {#if latest && latest !== test.runKey}
    <time class="earlier" datetime={test.date}>{test.reprint ? '汇总 ' : '取自 '}{test.date}</time>
  {/if}
</Source>
