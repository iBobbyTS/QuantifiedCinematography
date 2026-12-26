<script lang="ts">
  import Grid3X3 from '@lucide/svelte/icons/grid-3x3'
  import type { ReportView } from '../reportView'
  import type { Run } from '../schema'
  import { condition, conditionId, regionMetric, regionId, regionUnit, timestamp } from '../library'
  import RegionGrid from './RegionGrid.svelte'
  import { resolutionMaps, mapLabels, initialCell } from '../regions'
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
  const side = ['上', '左', '右', '下']
</script>

<section class="panel map">
  <div class="section-head">
    <h2><Grid3X3 />画面分布</h2>
    {#if single}
      <Source class="origin" at={single.at} source={single.source}>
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
  {#if ca}
    <p>
      色差面积按画面中心至角落距离的百分比表示。每格显示四边的平均值，单位为
      %，最多保留五位小数。缺测格不求均值，点选可看原始读数。颜色越亮代表色差面积越大。
    </p>
  {:else}
    <p>
      {#if current.main.roiMetric}以峰值的 {metric === 'MTF50P' ? '50%' : '20%'} 为阈值。{/if}
      每格显示上、左、右、下四个 {metric} 读数的均值（{unit}，取整）。点选格子查看原始读数。缺少测点时不计算均值。{unit ===
      '图示值'
        ? '原图未标单位，只供同图对照。'
        : '同一指标与单位下各档共用色阶。'}
    </p>
  {/if}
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
  <div class={['map-body', { ca }]}>
    <RegionGrid {current} {position} {min} {max} {change} />
    <div class="region">
      <h3>{current.main.label} · 第 {Math.floor(position / 5) + 1} 行，第 {(position % 5) + 1} 列</h3>
      <div class={single ? 'region-cross' : 'region-details'}>
        {#each cross as point, j}
          {#if point}
            {const test = $derived(point.test)}
            <Source at={test.at} source={test.source} desc={test.date + ' ' + (test.batchName ?? '')}>
              <small>{side[j]}</small>{point.value}
              {#if !single}<small>{test.date} · {timestamp(test.at)}</small>{/if}
            </Source>
          {:else}<span class="muted">{side[j]} —</span>{/if}
        {/each}
      </div>
      <small>{metric} · {unit}</small>
    </div>
  </div>
  {#each current.sources.filter((t) => t.note) as test}<p><ReadingNote {test} /></p>{/each}
  {#if new Set(current.sources.map((t) => t.runKey)).size > 1}<p class="map-condition">
      * 该格包含不同批次的测点。可切换至单次测试查看原始分布。
    </p>{/if}
</section>
