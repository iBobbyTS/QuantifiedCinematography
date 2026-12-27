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
    selection,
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
    selection: number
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
  let available = $state(0)
  let viewport: HTMLDivElement
  let padding = $derived(Math.max(19, ...ticks.map(([, label]) => Math.ceil(label.length * 3.7) + 5)))
  let step = $derived(Math.max(padding * 2, available < 560 ? 42 : 66))
  // When the graph overflows, give each visible label a whole slot so shared
  // links don't cut off a digit from the label at either edge.
  let slots = $derived(Math.max(1, Math.floor(available / step)))
  let scrolling = $derived(slots < ticks.length)
  let slot = $derived(available ? available / slots : step)
  let inset = $derived(scrolling ? slot / 2 : padding)
  let width = $derived(scrolling ? slot * ticks.length : available)
  const x = (n: number) =>
    inset + (ticks.findIndex((t) => t[0] === n) * (width - 2 * inset)) / (ticks.length - 1)
  // Bring the saved position into view on a deep link or a selection change.
  // A temporary hover or keyboard preview must never drag the plot underneath the pointer.
  $effect(() => {
    const target = x(selection)
    if (!available || !viewport || !scrolling) return
    // ResizeObserver can update the width before the SVG's new scroll range is committed.
    const size = slot,
      view = available,
      edge = padding
    const frame = requestAnimationFrame(() => {
      const left = viewport.scrollLeft
      const offset = Math.round(left / size)
      const first =
        target < left + edge || target > left + view - edge
          ? Math.round((target - view / 2) / size)
          : offset
      viewport.scrollLeft = first * size
    })
    return () => cancelAnimationFrame(frame)
  })
  const y = (v: number) => 18 + ((max - v) * 177) / (max - min)
  let m = $derived(metrics[metric])
  let jumps = $derived(
    high === low ? [high] : Array.from({ length: 5 }, (_, i) => low + ((high - low) * i) / 4),
  )
  let digits = $derived(Math.min(7, Math.max(0, 1 - Math.floor(Math.log10((high - low) / 4 || 1)))))
  let scale = $derived(
    jumps.map((v) => ({ v, label: formatValue(high === low ? v : Number(v.toFixed(digits))) })),
  )
  let margin = $derived(Math.max(40, ...scale.map(({ label }) => Math.ceil(label.length * 7.4) + 8)))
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

<div class="curve-frame">
  <svg class="curve-scale" width={margin} height="244" aria-hidden="true">
    {#each scale as { v, label }}
      <text x={margin - 6} y={y(v) + 4} text-anchor="end">{label}</text>
    {/each}
  </svg>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Scrollable region needs keyboard access.) -->
  <div
    class="series-svg"
    bind:this={viewport}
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
        <line x1="0" x2={width} y1={y(v)} y2={y(v)} stroke="var(--line-strong)" stroke-dasharray="3 4" />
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
                formatValue(value(p), m.unit) + ' ' + m.unit,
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
                class={{ 'cursor-point': emphasized && p.n === selection }}
                fill="var(--surface)"
                stroke-width={2.5}
              />
            </a>
          {/each}
        </g>
      {/each}
    </svg>
  </div>
</div>
