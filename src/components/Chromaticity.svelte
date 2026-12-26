<script lang="ts">
  import { xyReadings, rgbSets, series, type XYReading } from '../colour'
  import { condition, title, timestamp, sourceURL } from '../library'
  import { formatValue } from '../metrics'
  import type { Run, Test } from '../schema'
  import Source from './Source.svelte'
  let { runs, all = true, selected }: { runs: Run[]; all?: boolean; selected?: Test[] } = $props()
  let points = $derived(xyReadings(runs, all, selected))
  let sets = $derived(rgbSets(points))
  let hover = $state<string>()
  function pin(p: XYReading) {
    return p.index + ' ' + p.key
  }
  let current = $derived(points.find((p) => pin(p) === hover))
  let extent = $derived(
    Math.max(
      0.8,
      ...points.map((p) => (p.point ? Math.ceil(10 * Math.max(p.point.x, p.point.y)) / 10 : 0)),
    ),
  )
  let ticks = $derived(Array.from({ length: Math.round(10 * extent) + 1 }, (_, i) => i / 10))
  const x = (n: number) => 36 + (300 * n) / extent
  const y = (n: number) => 320 - (300 * n) / extent
  function label(i: number) {
    return (
      title(runs[i]) +
      (runs.filter((r) => r.id === runs[i].id).length > 1 ? ' · 第 ' + (i + 1) + ' 列' : '')
    )
  }
  function name(p: XYReading) {
    return label(p.index) + ' · ' + p.main.label + ' ' + condition(p.main)
  }
  function pair(p: XYReading) {
    return p.point ? 'x ' + formatValue(p.point.x) + ' / y ' + formatValue(p.point.y) : ''
  }
</script>

{#snippet coordinate(t: Test | undefined, k: 'ciex' | 'ciey', own: boolean)}
  {#if t}
    <Source source={t.source} at={t.at} desc={t.label + ' · ' + t.date}>
      <b>{k === 'ciex' ? 'x' : 'y'} {formatValue(t.values[k])}</b>
      {#if own}<small>{t.date} · {timestamp(t.at)} ↗</small>{/if}
    </Source>
  {:else}
    <span class="muted">未测</span>
  {/if}
{/snippet}

{#if points.some((p) => p.point)}
  <section class="xy-panel" aria-label="CIE 1931 xy 色度坐标">
    <h3>色度坐标 <small>CIE 1931 xy</small></h3>
    <p>
      点击坐标查看原片。{#if sets.length}连线仅连接同批次、同一工况下的红绿蓝三点。{/if}{#if points.some((p) => p.split)}空心点的两个坐标来自不同测量。{/if}
    </p>
    <div class="xy-layout">
      <svg
        class="xy-plot"
        viewBox="0 0 364 353"
        role="group"
        aria-label="xy 色度散点图，坐标原点在左下角"
      >
        {#each ticks as n}
          <path class="grid" d={'M ' + x(n) + ' 20 V320 M36 ' + y(n) + ' H336'} />
          {#if Math.round(n * 10) % 2 === 0 || n === extent}
            <text x={x(n)} y="339" text-anchor="middle">{n}</text>
            <text x="27" y={y(n) + 4} text-anchor="end">{n}</text>
          {/if}
        {/each}
        <text x="348" y="324" class="axis">x</text>
        <text x="32" y="12" class="axis">y</text>
        <path class="frame" d="M36 20 V320 H336" />
        {#each sets as set}
          <polygon
            points={set.map((p) => x(p.point!.x) + ',' + y(p.point!.y)).join(' ')}
            fill={series[set[0].index]}
            fill-opacity={current?.index === set[0].index ? 0.12 : 0.045}
            stroke={series[set[0].index]}
            stroke-dasharray={['', '7 4', '3 3', '12 3 2 3'][set[0].index]}
            opacity={!current || current.index === set[0].index ? 0.96 : 0.28}
          />
        {/each}
        {#if current?.point}
          <path class="guides" d={'M36 ' + y(current.point.y) + ' H' + x(current.point.x) + ' V320'} />
        {/if}
        {#each points as p (pin(p))}
          {#if p.point && p.tx}
            <a
              href={sourceURL(p.tx.source, p.tx.at)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={name(p) + ' · ' + pair(p) + ' · 查看 x 来源 ' + timestamp(p.tx.at)}
              onfocus={() => (hover = pin(p))}
              onblur={() => (hover = undefined)}
              onpointerenter={() => (hover = pin(p))}
              onpointerleave={() => (hover = undefined)}
            >
              <title>{name(p)} · {pair(p)} · x 来源 {timestamp(p.tx.at)}</title>
              <circle cx={x(p.point.x)} cy={y(p.point.y)} r="10" fill="transparent" />
              <circle
                class="dot"
                cx={x(p.point.x)}
                cy={y(p.point.y)}
                fill={p.split ? 'var(--surface)' : series[p.index]}
                stroke={p.split ? series[p.index] : 'var(--bg)'}
                r={p === current ? 7 : 5}
                opacity={current && p !== current ? 0.4 : 1}
              />
            </a>
          {/if}
        {/each}
        {#if current?.point}<circle
            cx={x(current.point.x)}
            cy={y(current.point.y)}
            r="9"
            fill="none"
            stroke="var(--fg)"
            pointer-events="none"
          />{/if}
      </svg>
      <div class="xy-table">
        {#each runs as run, i (run.id + '/' + i)}
          {const group = $derived(points.filter((p) => p.index === i))}
          <h4><i style:background-color={series[i]}></i>{label(i)}</h4>
          {#if !group.length}<p>该批次未测</p>{/if}
          {#each group as p (p.key)}
            {const same = $derived(
              p.tx && p.ty && !p.split && p.tx.at === p.ty.at && p.tx.source.bvid === p.ty.source.bvid,
            )}
            <div
              class={['xy-row', { active: current === p }]}
              role="group"
              aria-label={name(p)}
              onfocusin={() => (hover = pin(p))}
              onfocusout={() => (hover = undefined)}
              onpointerenter={() => (hover = pin(p))}
              onpointerleave={() => (hover = undefined)}
            >
              <span>
                {p.main.label}
                {#if p.main.conditions}<small>{condition(p.main)}</small>{/if}
                {#if p.split}<small class="warning">跨次读数</small>{/if}
              </span>
              <div class="coordinates">
                {@render coordinate(p.tx, 'ciex', !same)}
                {@render coordinate(p.ty, 'ciey', !same)}
              </div>
              {#if same}
                <Source class="moment" source={p.main.source} at={p.main.at} desc={name(p)}>
                  {p.main.date} · {timestamp(p.main.at)} ↗
                </Source>
              {/if}
            </div>
          {/each}
        {/each}
      </div>
    </div>
  </section>
{/if}

<style>
  .xy-panel {
    margin: 24px 0;
    padding: clamp(12px, 2vw, 26px);
    border: 1px solid var(--line);
    border-radius: 12px;
    container-type: inline-size;
    background: var(--surface);
  }
  .xy-panel h3 small {
    font: 13px var(--mono);
    margin-left: 7px;
  }
  .xy-panel p {
    color: var(--muted);
    font-size: 13px;
    line-height: 1.7;
    margin: 8px 0 16px;
  }
  .xy-layout {
    display: grid;
    align-items: start;
    grid-template-columns: minmax(0, 1fr) minmax(330px, 1.1fr);
    gap: 16px 32px;
  }
  .xy-plot {
    display: block;
    align-self: center;
    width: 100%;
    height: auto;
    max-width: 480px;
    margin: auto;
    overflow: visible;
  }
  .xy-plot text {
    fill: var(--muted);
    font: 12px var(--mono);
  }
  .xy-plot .axis {
    fill: var(--fg);
    font-size: 14px;
  }
  path {
    fill: none;
    stroke: var(--line);
    stroke-width: 1px;
  }
  path.frame {
    stroke: var(--muted);
  }
  path.guides {
    stroke: var(--fg);
    stroke-dasharray: 2 4;
  }
  .xy-table {
    min-width: 0;
  }
  .xy-table h4 {
    font-size: 14px;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    padding-top: 16px;
    overflow-wrap: anywhere;
  }
  .xy-table i {
    width: 10px;
    height: 10px;
    display: inline-block;
    flex-shrink: 0;
    border-radius: 50%;
  }
  .xy-row {
    display: grid;
    grid-template-columns: minmax(70px, 1fr) minmax(176px, 1.45fr);
    align-items: center;
    font-size: 13px;
    padding: 12px 6px;
    gap: 4px 10px;
    border-bottom: 1px solid var(--line);
    overflow-wrap: anywhere;
  }
  .xy-row.active {
    background: var(--raised);
    border-radius: 6px;
  }
  .xy-row small {
    display: block;
    font: 11px/1.6 var(--font);
    color: var(--muted);
  }
  .xy-row small.warning {
    color: var(--warning);
  }
  .coordinates {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .xy-row b {
    font: 500 13px var(--mono);
  }
  .xy-row :global(.moment) {
    grid-column: 2;
    color: var(--muted);
    font: 12px var(--mono);
  }
  .xy-row :global(.source:hover) {
    color: var(--accent);
  }
  @container (max-width:660px) {
    .xy-layout {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
  }
  @container (max-width:275px) {
    .xy-row {
      grid-template-columns: minmax(0, 1fr);
    }
    .xy-row :global(.moment) {
      grid-column: 1;
    }
  }
</style>
