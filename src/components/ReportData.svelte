<script lang="ts">
  import Info from '@lucide/svelte/icons/info'
  import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column'
  import Table2 from '@lucide/svelte/icons/table-2'
  import { metricIds } from '../library'
  import { metrics } from '../metrics'
  import type { Run } from '../schema'
  import type { ReportView } from '../reportView'
  import Results from './Results.svelte'
  import ResolutionMap from './ResolutionMap.svelte'
  let { run, view }: { run: Run; view: ReportView } = $props()
  let ids = $derived(metricIds(run))
  let groups = $derived([...new Set(ids.map((k) => metrics[k].group))])
  let chosen = $derived(view.params.get('metric') ?? '')
  let table = $derived(view.params.get('view') === 'table')
  let metric = $derived(ids.includes(chosen) ? chosen : ids[0])
  let m = $derived(metrics[metric])
  let keys = $derived(ids.filter((k) => metrics[k].group === m.group))
  function change(key: string) {
    if (key !== metric) view.update({ metric: key }, 'filters')
  }
  function showTable(yes: boolean) {
    if (yes !== table) view.update({ view: yes ? 'table' : undefined, metric }, 'plot')
  }
</script>

{#if metric}
  <section class="panel report-data">
    <div class="section-head">
      <h2>测量结果</h2>
      <div class="switch">
        <button type="button" aria-label="条形图" aria-pressed={!table} onclick={() => showTable(false)}>
          <ChartNoAxesColumn />
        </button>
        <button type="button" aria-label="数据表" aria-pressed={table} onclick={() => showTable(true)}>
          <Table2 />
        </button>
      </div>
    </div>
    <div class="group-tabs">
      {#each groups as g}
        <button
          type="button"
          aria-pressed={m.group === g}
          onclick={() => change(ids.find((k) => metrics[k].group === g)!)}
        >
          {g}
        </button>
      {/each}
    </div>
    {#if !table && keys.length > 1}
      <div class="tabs">
        {#each keys as k}<button type="button" aria-pressed={k === metric} onclick={() => change(k)}>
            {metrics[k].name}
          </button>{/each}
      </div>
    {/if}
    {#if !table}<div class="definition"><Info size={15} /><span>{m.detail}</span></div>{/if}
    {#key table ? m.group : metric}
      <Results {view} {run} {keys} {metric} {table} />
    {/key}
  </section>
{/if}
{#if run.tests.some((t) => t.roi)}<ResolutionMap {run} {view} />{/if}
