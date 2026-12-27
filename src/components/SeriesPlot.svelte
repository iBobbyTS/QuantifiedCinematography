<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import type { ReportView } from '../reportView'
  import type { Test } from '../schema'
  import { readingSource, timestamp } from '../library'
  import { sweeps, plotColors as colors, lineId, type Point } from '../sweep'
  import CurvePlot from './CurvePlot.svelte'
  import { formatValue, metrics } from '../metrics'
  import Source from './Source.svelte'
  let { rows, metric, view }: { rows: Test[]; metric: string; view: ReportView } = $props()
  let peek = $state.raw<[number, number] | null>(null)
  let all = $derived(sweeps(rows))
  let axis = $derived(
    Math.max(
      0,
      all.findIndex((g) => g.axis === view.params.get('axis')),
    ),
  )
  let graph = $derived(all[axis])
  let list = $derived(graph?.list ?? [])
  let ticks = $derived(graph?.ticks ?? [])
  let focus = $derived(view.params.get('solo') === '1' && list.length > 1)
  let active = $derived(
    Math.max(
      0,
      list.findIndex((s) => lineId(s) === view.params.get('line')),
    ),
  )
  let line = $derived(list[peek?.[0] ?? active] ?? list[active])
  let selected = $derived(
    list[active]?.points.find((p) => p.label === view.params.get('point')) ?? list[active]?.points[0],
  )
  let point = $derived((peek ? line?.points[peek[1]] : selected) ?? line?.points[0])
  function select(id: number, spot: number) {
    peek = null
    view.update({ axis: graph.axis, line: lineId(list[id]), point: list[id].points[spot].label })
  }
  const value = (p: Point) => p.test.values[metric]
  let m = $derived(metrics[metric])
</script>

{#if graph && line && point}
  <div class="series">
    <div class="series-head">
      <strong>{m.name}{m.unit ? ' · ' + m.unit : ''}</strong>
      <span>{graph.axis}按各测试点等距排列</span>
      {#if all.length > 1}
        <select
          value={axis}
          aria-label="横轴"
          onchange={(e) => {
            peek = null
            view.update({ axis: all[+e.currentTarget.value].axis }, 'line')
          }}
        >
          {#each all as g, i}<option value={i}>{g.axis}</option>{/each}
        </select>
      {/if}
      {#if list.length > 1}
        <label class="check">
          <input
            type="checkbox"
            checked={focus}
            onchange={(e) => view.update({ solo: e.currentTarget.checked ? '1' : undefined })}
          />仅看选中曲线
        </label>
      {/if}
    </div>
    <CurvePlot
      lines={list}
      {metric}
      axis={graph.axis}
      {ticks}
      active={list.indexOf(line)}
      point={point.n}
      selection={selected.n}
      {focus}
      preview={(next) => (peek = next)}
    />
    <div class="series-read">
      <select
        aria-label="曲线条件"
        value={list.indexOf(line)}
        onchange={(e) => select(+e.currentTarget.value, 0)}
        style:border-left={'4px solid ' + colors[list.indexOf(line) % colors.length]}
      >
        {#each list as s, i}<option value={i}>{s.caption} · {s.points[0].test.date}</option>{/each}
      </select>
      <select
        aria-label="曲线测点"
        value={line.points.indexOf(point)}
        onchange={(e) => select(list.indexOf(line), +e.currentTarget.value)}
      >
        {#each line.points as p, i}<option value={i}>{p.label}</option>{/each}
      </select>
      <Source {...readingSource(point.test)} class="series-value">
        {formatValue(value(point), m.unit) + ' ' + m.unit}
        {#if point.test.conditions?.['参照样本']}<small>
            参照样本 {point.test.conditions['参照样本']}
          </small>{/if}
        <small>{point.test.date}　{timestamp(point.test.at)}</small>
        <ArrowUpRight size={14} />
      </Source>
    </div>
    <small>连线仅展示同一批次内至少三个测点的趋势，完整读数见下方。点击测点回看原片。</small>
  </div>
{/if}
