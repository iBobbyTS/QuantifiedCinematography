<script lang="ts">
  import ChartSpline from '@lucide/svelte/icons/chart-spline'
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import { alignCurves, curveChoices } from '../compareCurves'
  import { lineId, plotColors } from '../sweep'
  import { columnLabel } from '../compareView'
  import { readingSource, timestamp } from '../library'
  import { formatValue, metrics } from '../metrics'
  import type { Run } from '../schema'
  import type { ReportView } from '../reportView'
  import Source from './Source.svelte'
  import CurvePlot from './CurvePlot.svelte'

  let { runs, ids, view }: { runs: Run[]; ids: string[]; view: ReportView } = $props()
  let choices = $derived(curveChoices(runs, ids))
  let item = $derived(choices.find((g) => g.metric === view.params.get('trend')) ?? choices[0])
  let choice = $derived(item?.axes.find((c) => c.axis === view.params.get('across')) ?? item?.axes[0])
  let chart = $derived(choice && alignCurves(choice, view.params))
  let labels = $derived(runs.map((_, i) => columnLabel(runs, i)))
  let peek = $state.raw<[number, number] | null>(null)
  let selected = $derived((peek && chart?.selected[peek[0]]?.points[peek[1]]?.n) ?? chart?.current[0])
  let tick = $derived(chart?.ticks.find(([n]) => n === selected) ?? chart?.current)
  let references = $derived(
    new Set(chart?.at(selected).flatMap((p) => (p ? [p.test.conditions?.['参照样本']] : []))),
  )
  let isOpen = $derived(view.params.get('curves') !== 'off')
  function change(metric: string, axis?: string) {
    peek = null
    view.update({
      trend: metric,
      across: axis,
      tick: undefined,
      ...Object.fromEntries(runs.map((_, i) => ['series.' + i, undefined])),
    })
  }
  function select(fields: Record<string, string>) {
    peek = null
    view.update({ trend: item.metric, across: choice.axis, ...fields })
  }
</script>

{#if chart && item && tick}
  {const m = $derived(metrics[item.metric])}
  <section class="series compare-curves">
    <div class="series-head">
      <button
        class="curve-title"
        type="button"
        aria-expanded={isOpen}
        onclick={() => {
          peek = null
          view.update({ curves: isOpen ? 'off' : undefined })
        }}
      >
        <ChartSpline size={18} />对比曲线<ChevronDown size={15} />
      </button>
      {#if isOpen}
        <select
          aria-label="对比曲线指标"
          value={item.metric}
          onchange={(e) => change(e.currentTarget.value)}
        >
          {#each choices as { metric }}
            <option value={metric}>
              {metrics[metric].name}{metrics[metric].unit ? ' · ' + metrics[metric].unit : ''}
            </option>
          {/each}
        </select>
        {#if item.axes.length > 1}
          <select
            aria-label="对比曲线横轴"
            value={choice.axis}
            onchange={(e) => change(item.metric, e.currentTarget.value)}
          >
            {#each item.axes as a}<option>{a.axis}</option>{/each}
          </select>
        {:else}<span>{choice.axis}</span>{/if}
        <select
          aria-label="对比曲线测点"
          value={String(chart.current[0])}
          onchange={(e) => select({ tick: e.currentTarget.value })}
        >
          {#each chart.ticks as [n, label]}<option value={String(n)}>{label}</option>{/each}
        </select>
        {#if chart.different || references.size > 1}<small class="attention">工况不同</small>{/if}
      {:else}<span>{m.name} · {choice.axis}</span>{/if}
    </div>
    {#if isOpen}
      <CurvePlot
        lines={chart.selected}
        metric={item.metric}
        axis={choice.axis}
        ticks={chart.ticks}
        point={selected}
        selection={chart.current[0]}
        {labels}
        preview={(next) => (peek = next)}
      />
      <div class="curve-columns">
        {#each chart.at(selected) as p, i}
          {const line = $derived(chart.selected[i])}
          <div class="curve-detail" style:--ink={plotColors[i]}>
            <h4>{labels[i]}</h4>
            {#if p?.test.conditions?.['参照样本']}<small>
                参照样本 {p.test.conditions['参照样本']}
              </small>{/if}
            <div class="curve-point">
              <span>{tick[1]}</span>
              {#if p}
                <Source
                  class="curve-source"
                  {...readingSource(p.test)}
                  desc={labels[i] + ' ' + m.name + ' ' + p.label}
                >
                  <strong>{formatValue(p.test.values[item.metric], m.unit)} {m.unit}</strong>
                  <small>{timestamp(p.test.at)}<ArrowUpRight size={12} /></small>
                </Source>
              {:else}
                <small>无读数</small>
              {/if}
            </div>
            {#if choice.choices[i].length > 1}
              <select
                aria-label={labels[i] + ' 曲线条件'}
                value={lineId(line)}
                onchange={(e) => select({ ['series.' + i]: e.currentTarget.value })}
              >
                {#each choice.choices[i] as s}<option value={lineId(s)}>
                    {s.caption} · {s.points[0].test.date}
                  </option>{/each}
              </select>
            {/if}
            <small>
              {line.caption} ·
              <span class="curve-date">
                {line.points[0].test.date}
                {line.points[0].test.measuredOn ? '实测' : '发布'}
              </span>
            </small>
          </div>
        {/each}
      </div>
      <small>横轴按测点等距排列。点击测点或读数回看原片。</small>
    {/if}
  </section>
{/if}

<style>
  .compare-curves {
    margin: 20px 0;
    padding: 18px;
    background: var(--surface);
    min-width: 0;
  }
  .curve-title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--fg);
    font-size: 16px;
    font-weight: 650;
    padding: 3px 0;
    margin-right: 10px;
  }
  .curve-title :global(svg:first-child) {
    color: var(--accent);
  }
  .curve-title[aria-expanded='true'] :global(svg:last-child) {
    transform: rotate(180deg);
  }
  .curve-columns {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 16px;
    margin: 8px 0 14px;
  }
  .curve-detail {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow-wrap: anywhere;
  }
  h4 {
    display: flex;
    gap: 7px;
    align-items: baseline;
    font-size: 14px;
    margin: 0;
  }
  h4::before {
    content: '';
    display: block;
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--ink);
  }
  .curve-detail > small {
    line-height: 1.55;
    color: var(--muted);
  }
  .curve-date {
    white-space: nowrap;
  }
  .curve-detail select {
    font-size: 13px;
    padding: 6px 10px;
    width: 100%;
    min-width: 0;
  }
  .curve-point {
    display: flex;
    align-items: baseline;
    gap: 6px 14px;
    flex-wrap: wrap;
    font-size: 13px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .curve-point :global(a.curve-source) {
    display: inline-flex;
    align-items: baseline;
    gap: 5px 10px;
    flex-wrap: wrap;
    color: var(--ink);
  }
  .curve-point :global(a.curve-source:hover) {
    text-decoration: underline;
  }
  .curve-point strong {
    font-size: 18px;
  }
  .curve-point small {
    display: inline-flex;
    align-items: center;
    font-family: var(--mono);
    font-size: 12px;
  }
  @media (max-width: 970px) {
    .curve-columns {
      grid-auto-flow: row;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 590px) {
    .curve-columns {
      grid-template-columns: minmax(0, 1fr);
    }
    .compare-curves {
      padding: 12px;
    }
    .curve-title {
      width: 100%;
    }
  }
</style>
