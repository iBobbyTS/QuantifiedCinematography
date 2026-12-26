<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import type { ReportView } from '../reportView'
  import type { Test } from '../schema'
  import { condition, sourceURL, timestamp } from '../library'
  import { sweeps } from '../sweep'
  import { formatValue, metrics } from '../metrics'
  import Source from './Source.svelte'
  let { rows, metric, view }: { rows: Test[]; metric: string; view: ReportView } = $props()
  let peek = $state.raw<[number, number] | null>(null)
  const colors = ['var(--accent)', 'var(--aqua)', 'var(--violet)', 'var(--gold)', 'var(--blue)']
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
  type Line = (typeof list)[number]
  type Point = Line['points'][number]
  const lineId = (s: Line) => [s.points[0].test.runKey, s.points[0].test.date, s.caption].join(' ')
  let focus = $derived(view.params.get('solo') === '1' && list.length > 1)
  let active = $derived(
    Math.max(
      0,
      list.findIndex((s) => lineId(s) === view.params.get('line')),
    ),
  )
  let line = $derived(list[peek?.[0] ?? active] ?? list[active])
  let point = $derived(
    (peek ? line?.points[peek[1]] : line?.points.find((p) => p.label === view.params.get('point'))) ??
      line?.points[0],
  )
  function select(id: number, spot: number) {
    peek = null
    view.update({ axis: graph.axis, line: lineId(list[id]), point: list[id].points[spot].label })
  }
  const value = (p: Point) => p.test.values[metric]
  let visible = $derived(focus ? [line] : list)
  let nums = $derived(visible.flatMap((x) => x.points.map(value)))
  let low = $derived(Math.min(...nums)),
    high = $derived(Math.max(...nums))
  let gap = $derived(Math.max((high - low) * 0.11, Math.abs(high) * 0.001, 0.00001))
  let min = $derived(low - gap),
    max = $derived(high + gap)
  let width = $derived(Math.max(680, 78 + ticks.length * 74))
  const x = (v: number) => 70 + (ticks.findIndex((t) => t[0] === v) * (width - 125)) / (ticks.length - 1)
  const y = (v: number) => 18 + ((max - v) * 177) / (max - min)
  let m = $derived(metrics[metric])
  let jumps = $derived(
    high === low ? [high] : Array.from({ length: 5 }, (_, i) => low + ((high - low) * i) / 4),
  )
  let digits = $derived(Math.min(7, Math.max(0, 1 - Math.floor(Math.log10((high - low) / 4 || 1)))))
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
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (Scrollable region needs keyboard access.) -->
    <div
      class="series-svg"
      onmouseleave={() => (peek = null)}
      onfocusout={() => (peek = null)}
      tabindex="0"
      role="region"
      aria-label={m.name + ' · ' + graph.axis + ' 曲线'}
    >
      <svg {width} viewBox={'0 0 ' + width + ' 244'} aria-label="测量曲线，选择实测点可回看原片">
        {#each jumps as v}
          <g>
            <line
              x1="65"
              x2={width - 40}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--line-strong)"
              stroke-dasharray="3 4"
            />
            <text x="55" y={y(v) + 4} text-anchor="end">
              {formatValue(high === low ? v : Number(v.toFixed(digits)))}
            </text>
          </g>
        {/each}
        {#each ticks as [n, l]}<text x={x(n)} y="221" text-anchor="middle">{l}</text>{/each}
        {#each visible as s (lineId(s))}
          {const id = $derived(list.indexOf(s))}
          <g stroke={colors[id % colors.length]} opacity={line === s ? 1 : 0.48}>
            <polyline
              fill="none"
              stroke-width={line === s ? 2.75 : 1.6}
              stroke-linejoin="round"
              points={s.points.map((p) => x(p.n) + ',' + y(value(p))).join(' ')}
            />
            {#each s.points as p, j (p.n)}
              {const hint = $derived(
                [
                  p.label,
                  formatValue(value(p)) + ' ' + m.unit,
                  condition(p.test),
                  p.test.date,
                  timestamp(p.test.at),
                ].join(' · '),
              )}
              <a
                aria-label={hint}
                href={sourceURL(p.test.source, p.test.at)}
                rel="noopener noreferrer"
                target="_blank"
                onmouseenter={() => (peek = [id, j])}
                onfocus={() => (peek = [id, j])}
              >
                <title>{hint}</title>
                <circle
                  cx={x(p.n)}
                  cy={y(value(p))}
                  r={s === line && p === point ? 6 : 4}
                  fill="var(--surface)"
                  stroke-width={2.5}
                />
              </a>
            {/each}
          </g>
        {/each}
      </svg>
    </div>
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
      <Source source={point.test.source} at={point.test.at} class="series-value">
        {formatValue(value(point)) + ' ' + m.unit}
        <small>{point.test.date}　{timestamp(point.test.at)}</small>
        <ArrowUpRight size={14} />
      </Source>
    </div>
    <small>连线仅展示同一批次内至少三个测点的趋势，完整读数见下方。点击测点回看原片。</small>
  </div>
{/if}
