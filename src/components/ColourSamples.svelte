<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import { colourSamples, swatch, type ColourReading } from '../colour'
  import { condition, title, timestamp } from '../library'
  import { formatValue } from '../metrics'
  import type { Run, Test } from '../schema'
  import Source from './Source.svelte'
  let { runs, all = true, selected }: { runs: Run[]; all?: boolean; selected?: Test[] } = $props()
  let rows = $derived(colourSamples(runs, all, selected))
  let same = $derived(runs.length > 1 && runs.every((x) => x.id === runs[0].id))
</script>

{#snippet reading(cell?: ColourReading)}
  {#if cell}
    {const hue = $derived(cell.hue)}
    {const sat = $derived(cell.sat)}
    <i aria-hidden="true" style:background-color={swatch(hue?.values.hue, sat?.values.sat)}></i>
    <div>
      {#if hue}<Source source={hue.source} at={hue.at} desc={'实测色相 · ' + hue.date}>
          H{formatValue(hue.values.hue)}
        </Source>{:else}H —{/if}
      {#if sat}<Source source={sat.source} at={sat.at} desc={'实测饱和度 · ' + sat.date}>
          S{formatValue(sat.values.sat)}
        </Source>{:else}S —{/if}
    </div>
    {#each [...new Set([hue, sat])] as t}
      {#if t}<Source source={t.source} at={t.at}>
          <small>{t.date} · {timestamp(t.at)}<ArrowUpRight size={12} /></small>
        </Source>{/if}
    {/each}
  {:else}<span class="muted">未测</span>{/if}
{/snippet}
{#if rows.length}
  <section class="colour-samples" aria-label="色光样本对照">
    <h3>色光样本对照</h3>
    <p>H 为色相角，S 为饱和度百分比。色块用相同明度的 HSV 示意读数差异，实际光色请看原片。</p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (Scrollable region needs keyboard access.) -->
    <div class="scroll" tabindex="0" role="region" aria-label="目标和各灯色相与饱和度">
      <table>
        <thead>
          <tr>
            <th>目标样本</th>
            {#each runs as r, i}<th>
                {title(r)}{#if same}
                  · 第 {i + 1} 列{/if}
              </th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each rows as { hue, sat, cells, source }}
            <tr>
              <th scope="row">
                <Source source={source.source} at={source.at} desc={condition(source)}>
                  <i aria-hidden="true" style:background-color={swatch(hue, sat)}></i>
                  {source.label}
                  <ArrowUpRight size={12} /><small>{condition(source)}</small>
                </Source>
              </th>
              {#each cells as cell}<td>{@render reading(cell)}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
{/if}
