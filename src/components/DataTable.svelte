<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import type { Test } from '../schema'
  import { readingSource, measurementsByCondition, condition, timestamp } from '../library'
  import { durationLabel, metrics, formatValue } from '../metrics'
  import Source from './Source.svelte'
  import ReadingNote from './ReadingNote.svelte'
  let { tests, ids }: { tests: Test[]; ids: string[] } = $props()
  let rows = $derived(measurementsByCondition(tests, ids))
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Scrollable region needs keyboard access.) -->
<div class="scroll" tabindex="0" role="region" aria-label="测量值表格">
  <table>
    <thead>
      <tr>
        <th>条件</th>{#each ids as id}<th>
            {metrics[id].name} <small>{metrics[id].unit}</small>
          </th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as { main, notes, fields }}
        <tr>
          <th scope="row">
            <div class="row-label">
              <strong>{main.label}</strong>
              {#if main.conditions}<small>{condition(main)}</small>{/if}
              {#each [...notes.values()] as test}<ReadingNote {test} />{/each}
            </div>
          </th>
          {#each ids as id}
            {const t = $derived(fields[id])}
            {#if t}
              <td>
                <Source
                  class="table-source"
                  {...readingSource(t)}
                  desc={metrics[id].name + ' ' + t.label}
                >
                  <strong>{formatValue(t.values[id], metrics[id].unit)}</strong>
                  {#if durationLabel(metrics[id].unit, t.values[id])}<small class="duration-label">
                      {durationLabel(metrics[id].unit, t.values[id])}
                    </small>{/if}
                  <small>{t.date} {t.measuredOn ? '实测' : '发布'}</small>
                  <span>
                    {t.kind === 'voice' ? '口播 ' : t.kind === 'subtitle' ? '字幕 ' : ''}{timestamp(
                      t.at,
                    )}<ArrowUpRight size={12} />
                  </span>
                </Source>
              </td>
            {:else}<td class="muted">—</td>{/if}
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
