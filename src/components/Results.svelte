<script lang="ts">
  import type { Run } from '../schema'
  import type { ReportView } from '../reportView'
  import Bars from './Bars.svelte'
  import SeriesPlot from './SeriesPlot.svelte'
  import ColourSamples from './ColourSamples.svelte'
  import Rendering from './Rendering.svelte'
  import Chromaticity from './Chromaticity.svelte'
  import { isCri } from '../colour'
  import DataTable from './DataTable.svelte'
  let {
    run,
    view,
    keys,
    metric,
    table,
  }: { run: Run; view: ReportView; keys: string[]; metric: string; table: boolean } = $props()
  let ids = $derived(table ? keys : [metric])
  let source = $derived(run.tests.filter((t) => ids.some((k) => Object.hasOwn(t.values, k))))
  let names = $derived([...new Set(source.flatMap((t) => Object.keys(t.conditions ?? {})))])
  let options = $derived(
    names
      .map((name) => ({
        name,
        values: [
          ...new Set(
            source.map((t) => t.conditions?.[name]).filter((s): s is string => s !== undefined),
          ),
        ],
      }))
      .filter((f) => f.values.length > 1),
  )
  let filter = $derived<Record<string, string>>(
    Object.fromEntries(
      options.flatMap(({ name, values }) => {
        const v = view.params.get('f.' + name)
        return v && values.includes(v) ? [[name, v]] : []
      }),
    ),
  )
  let rows = $derived(
    source.filter((t) => Object.entries(filter).every(([k, v]) => !v || t.conditions?.[k] === v)),
  )
  let shown = $derived(keys.filter((k) => rows.some((t) => Object.hasOwn(t.values, k))))
  let enabled = $derived(Object.values(filter).some(Boolean))
</script>

{#if options.length}
  <div class="data-filters">
    {#each options as { name, values } (name)}
      <label>
        {name}
        <select
          value={Object.hasOwn(filter, name) ? filter[name] : ''}
          onchange={(e) => view.update({ ['f.' + name]: e.currentTarget.value }, 'plot')}
        >
          <option value="">全部</option>{#each values as v}<option value={v}>{v}</option>{/each}
        </select>
      </label>
    {/each}
    {#if enabled}<button class="link" onclick={() => view.update({}, 'filters')}>清除条件</button>{/if}
  </div>
{/if}
{#if !rows.length}
  <p class="muted">没有符合这些条件的测量。请调整筛选条件。</p>
{:else if table}
  <DataTable tests={rows} ids={shown} />
{:else}
  {#if metric === 'hue' || metric === 'sat'}<ColourSamples runs={[run]} selected={rows} />{/if}
  {#if isCri(metric)}<Rendering runs={[run]} {view} {keys} {metric} selected={rows} />{/if}
  {#if metric === 'ciex' || metric === 'ciey'}<Chromaticity runs={[run]} selected={rows} />{/if}
  {#key JSON.stringify(filter)}
    <SeriesPlot {rows} {metric} {view} />
  {/key}
  <Bars {rows} {metric} />
{/if}
