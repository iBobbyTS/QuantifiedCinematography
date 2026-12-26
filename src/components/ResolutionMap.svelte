<script lang="ts">
  import Grid3X3 from '@lucide/svelte/icons/grid-3x3'
  import type { ReportView } from '../reportView'
  import type { Run } from '../schema'
  import {
    readingSource,
    condition,
    conditionId,
    regionMetric,
    regionId,
    regionUnit,
    timestamp,
  } from '../library'
  import RegionGrid from './RegionGrid.svelte'
  import { resolutionMaps, mapLabels, initialCell, regionDirections, sides } from '../regions'
  import MapDirection from './MapDirection.svelte'
  import Source from './Source.svelte'
  import ReadingNote from './ReadingNote.svelte'
  let { run, view }: { run: Run; view: ReportView } = $props()
  let maps = $derived(resolutionMaps(run.tests))
  let quantities = $derived([...new Set(maps.map((r) => regionMetric(r.main)))])
  let metric = $derived(
    regionMetric((maps.find((r) => regionId(r.main) === view.params.get('map')) ?? maps[0]).main),
  )
  let ca = $derived(metric === '色差面积')
  let rows = $derived(maps.filter((r) => regionMetric(r.main) === metric))
  function switchMetric(label: string) {
    const next = maps.filter((r) => regionMetric(r.main) === label)
    const target = next.find((r) => conditionId(r.main) === conditionId(current.main)) ?? next[0]
    if (target) view.update({ map: regionId(target.main), cell: undefined })
  }
  let index = $derived(
    Math.max(
      0,
      rows.findIndex((r) => regionId(r.main) === view.params.get('map')),
    ),
  )
  let cellNumber = $derived(Number(view.params.get('cell')))
  const pick = (n: number) => view.update({ map: regionId(rows[n].main) })
  const change = (n: number) => view.update({ map: regionId(rows[index].main), cell: String(n + 1) })
  let current = $derived(rows[index] ?? rows[0])
  let position = $derived(
    Number.isInteger(cellNumber) && cellNumber >= 1 && cellNumber <= 15
      ? cellNumber - 1
      : initialCell([current], ca ? 0 : 7),
  )
  let unit = $derived(regionUnit(current.main))
  let pixels = $derived(
    (unit === '图示值' ? [current] : rows.filter((r) => regionUnit(r.main) === unit)).flatMap((r) =>
      r.points.flatMap((p) => (p ? [p.value] : [])),
    ),
  )
  let min = $derived(Math.min(...pixels)),
    max = $derived(Math.max(...pixels))
  const cell = (j: number) => current.points.slice(j * 4, j * 4 + 4)
  let single = $derived(current.sources.length === 1 ? current.main : undefined)
  let labels = $derived(mapLabels(rows))
  let cross = $derived(cell(position))
  let directions = $derived(regionDirections([current], view.params.get('side')))
</script>

<section class="panel map">
  <div class="section-head">
    <h2><Grid3X3 />画面分布</h2>
    {#if single}
      <Source class="origin" {...readingSource(single)}>
        <span>{single.date}</span><b>{timestamp(single.at)} ↗</b>
      </Source>
    {:else}<span class="muted">按测点分别标注来源</span>{/if}
  </div>
  {#if quantities.length > 1}<div class="group-tabs" role="group" aria-label="画面分布指标">
      {#each quantities as label}
        <button type="button" aria-pressed={metric === label} onclick={() => switchMetric(label)}>
          {label}
        </button>
      {/each}
    </div>{/if}
  <p>{metric} · {unit}。选择上、左、右、下切换全图读数。点选方格查看四个测点与出处。</p>
  <div class="tabs">
    {#each rows as r, i (regionId(r.main))}
      <button type="button" onclick={() => pick(i)} aria-pressed={i === index}>
        {labels[i]}
      </button>
    {/each}
  </div>
  {#if condition(current.main)}
    <p class="map-condition">
      {condition(current.main)}
    </p>
  {/if}
  <MapDirection {directions} select={(side) => view.update({ map: regionId(current.main), side })} />
  <div class={['map-body', { ca }]}>
    <RegionGrid {current} {position} direction={directions.current} {min} {max} {change} />
    <div class="region">
      <h3>{current.main.label} · 第 {Math.floor(position / 5) + 1} 行，第 {(position % 5) + 1} 列</h3>
      <div class={single ? 'region-cross' : 'region-details'}>
        {#each cross as point, j}
          {#if point}
            {const test = $derived(point.test)}
            <Source
              {...readingSource(test)}
              desc={test.date + ' ' + (test.batchName ?? '')}
              class={j === directions.current ? 'active-point' : ''}
            >
              <small>{sides[j]}</small>{point.value}
              {#if !single}<small>{test.date} · {timestamp(test.at)}</small>{/if}
            </Source>
          {:else}<span class="muted">{sides[j]} —</span>{/if}
        {/each}
      </div>
      <small>{metric} · {unit}</small>
    </div>
  </div>
  {#each current.sources.filter((t) => t.note || t.original || t.reprint || t.kind === 'description' || t.kind === 'pinned') as test}<p>
      <ReadingNote {test} />
    </p>{/each}
  {#if new Set(current.sources.map((t) => t.runKey)).size > 1}<p class="map-condition">
      * 该格包含不同批次的测点。可切换至单次测试查看原始分布。
    </p>{/if}
</section>
