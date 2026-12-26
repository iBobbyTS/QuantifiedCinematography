<script lang="ts">
  import Grid3X3 from '@lucide/svelte/icons/grid-3x3'
  import type { ReportView } from '../reportView'
  import type { Run } from '../schema'
  import { condition, regionId, regionUnit, timestamp } from '../library'
  import { cellMean, resolutionMaps } from '../regions'
  import Source from './Source.svelte'
  import ReadingNote from './ReadingNote.svelte'
  let { run, view }: { run: Run; view: ReportView } = $props()
  let rows = $derived(resolutionMaps(run.tests))
  let index = $derived(
    Math.max(
      0,
      rows.findIndex((r) => regionId(r.main) === view.params.get('map')),
    ),
  )
  let cellNumber = $derived(Number(view.params.get('cell')))
  let position = $derived(
    Number.isInteger(cellNumber) && cellNumber >= 1 && cellNumber <= 15 ? cellNumber - 1 : 7,
  )
  const pick = (n: number) => view.update({ map: regionId(rows[n].main) })
  const change = (n: number) => view.update({ map: regionId(rows[index].main), cell: String(n + 1) })
  let current = $derived(rows[index] ?? rows[0])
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
  let sameLabel = $derived(rows.filter((r) => r.main.label === current.main.label).length > 1)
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
  <p>
    每格显示上、左、右、下四个 MTF50 读数的均值（{unit}，取整）。点选格子查看原始读数。缺少测点时不计算均值。{unit ===
    '图示值'
      ? '原图未标单位，只供同图对照。'
      : '同单位各档共用色阶。'}
  </p>
  <div class="tabs">
    {#each rows as r, i}
      <button type="button" onclick={() => pick(i)} aria-pressed={i === index}>
        {r.main.label}{rows.some((other) => other !== r && other.main.label === r.main.label)
          ? ' · ' + (i + 1)
          : ''}
      </button>
    {/each}
  </div>
  {#if condition(current.main)}
    <p class="map-condition">
      {sameLabel ? current.main.label + ' · ' + (index + 1) + '　' : ''}{condition(current.main)}
    </p>
  {/if}
  <div class="map-body">
    <div class="map-grid">
      {#each Array(15) as _, j}
        {const points = $derived(cell(j))}
        {const mean = $derived(cellMean(points))}
        {const v = $derived(mean ?? (points.some(Boolean) ? '部分' : '—'))}
        {const mixed = $derived(new Set(points.flatMap((p) => (p ? [p.test.runKey] : []))).size > 1)}
        <button
          type="button"
          style:--intensity={mean === undefined ? 0 : (mean - min) / (max - min || 1)}
          onclick={() => change(j)}
          aria-label={'第' +
            (Math.floor(j / 5) + 1) +
            '行第' +
            ((j % 5) + 1) +
            '列 ' +
            v +
            (mixed ? ' 多批次' : '')}
          aria-pressed={j === position}
        >
          {v}{#if mixed}<sup>*</sup>{/if}
        </button>
      {/each}
    </div>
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
      <small>MTF50 · {unit}</small>
    </div>
  </div>
  {#each current.sources.filter((t) => t.note) as test}<p><ReadingNote {test} /></p>{/each}
  {#if new Set(current.sources.map((t) => t.runKey)).size > 1}<p class="map-condition">
      * 该格包含不同批次的测点。可切换至单次测试查看原始分布。
    </p>{/if}
</section>
