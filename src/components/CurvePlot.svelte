<script lang="ts">
  import { condition, readingURL, timestamp } from '../library'
  import { formatValue, metrics } from '../metrics'
  import { plotColors, type Series, type Point } from '../sweep'

  let {
    lines,
    metric,
    axis,
    ticks,
    active,
    point,
    focus = false,
    labels,
    preview,
  }: {
    lines: Series[]
    metric: string
    axis: string
    ticks: [number, string][]
    active?: number
    point: number
    focus?: boolean
    labels?: string[]
    preview: (target: [number, number] | null) => void
  } = $props()
  const value = (p: Point) => p.test.values[metric]
  let visible = $derived(
    lines.flatMap((line, index) => (!focus || active === index ? [{ line, index }] : [])),
  )
  let nums = $derived(visible.flatMap(({ line }) => line.points.map(value)))
  let low = $derived(Math.min(...nums)),
    high = $derived(Math.max(...nums))
  let gap = $derived(Math.max((high - low) * 0.11, Math.abs(high) * 0.001, 0.00001))
  let min = $derived(low - gap),
    max = $derived(high + gap)
  let available = $state(760)
  let width = $derived(
    Math.max(Math.min(available, 920), 90 + ticks.length * (available < 560 ? 57 : 72)),
  )
  const x = (n: number) => 65 + (ticks.findIndex((t) => t[0] === n) * (width - 100)) / (ticks.length - 1)
  const y = (v: number) => 18 + ((max - v) * 177) / (max - min)
  let m = $derived(metrics[metric])
  let jumps = $derived(
    high === low ? [high] : Array.from({ length: 5 }, (_, i) => low + ((high - low) * i) / 4),
  )
  let digits = $derived(Math.min(7, Math.max(0, 1 - Math.floor(Math.log10((high - low) / 4 || 1)))))
  function path(line: Series) {
    let prior = -2
    return line.points
      .map((p) => {
        const index = ticks.findIndex(([n]) => p.n === n)
        const command = prior === index - 1 ? 'L' : 'M'
        prior = index
        return command + x(p.n) + ' ' + y(value(p))
      })
      .join(' ')
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Scrollable region needs keyboard access.) -->
<div
  class="series-svg"
  bind:clientWidth={available}
  onmouseleave={() => preview(null)}
  onfocusout={() => preview(null)}
  tabindex="0"
  role="region"
  aria-label={m.name + ' · ' + axis + ' 曲线'}
>
  <svg
    viewBox={'0 0 ' + width + ' 244'}
    style:min-width={width + 'px'}
    aria-label="测量曲线，选择实测点可回看原片"
  >
    {#each jumps as v}
      <g>
        <line
          x1="61"
          x2={width - 26}
          y1={y(v)}
          y2={y(v)}
          stroke="var(--line-strong)"
          stroke-dasharray="3 4"
        />
        <text x="51" y={y(v) + 4} text-anchor="end">
          {formatValue(high === low ? v : Number(v.toFixed(digits)))}
        </text>
      </g>
    {/each}
    {#if labels}
      <line x1={x(point)} x2={x(point)} y1="14" y2="200" stroke="var(--dim)" stroke-dasharray="3 3" />
    {/if}
    {#each ticks as [n, l]}
      <text
        x={x(n)}
        y="222"
        text-anchor="middle"
        style:fill={n === point ? 'var(--fg)' : undefined}
        style:font-weight={n === point ? 700 : 400}
      >
        {l}
      </text>
    {/each}
    {#each visible as { line, index } (index)}
      {const emphasized = $derived(active === undefined || index === active)}
      <g stroke={plotColors[index % plotColors.length]} opacity={emphasized ? 1 : 0.48}>
        <path
          fill="none"
          stroke-width={emphasized ? 2.4 : 1.5}
          stroke-dasharray={labels ? [undefined, '8 4', '3 3', '10 3 2 3'][index] : undefined}
          stroke-linejoin="round"
          d={path(line)}
        />
        {#each line.points as p, j (p.n)}
          {const hint = $derived(
            [
              labels?.[index],
              p.label,
              formatValue(value(p)) + ' ' + m.unit,
              condition(p.test),
              p.test.date,
              timestamp(p.test.at),
            ]
              .filter(Boolean)
              .join(' · '),
          )}
          <a
            aria-label={hint}
            href={readingURL(p.test)}
            rel="noopener noreferrer"
            target="_blank"
            onmouseenter={() => preview([index, j])}
            onfocus={() => preview([index, j])}
          >
            <title>{hint}</title>
            <circle
              cx={x(p.n)}
              cy={y(value(p))}
              r={emphasized && p.n === point ? 6 : 4}
              fill="var(--surface)"
              stroke-width={2.5}
            />
          </a>
        {/each}
      </g>
    {/each}
  </svg>
</div>
