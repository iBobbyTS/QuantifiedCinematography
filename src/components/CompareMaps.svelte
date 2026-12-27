<script lang="ts">
  import { readingSource, condition, conditionId, timestamp } from '../library'
  import { type MapComparison, mapLabels, initialCell, regionDirections, sides } from '../regions'
  import MapDirection from './MapDirection.svelte'
  import type { Run } from '../schema'
  import RegionGrid from './RegionGrid.svelte'
  import Source from './Source.svelte'
  import ReadingNote from './ReadingNote.svelte'

  import type { ReportView } from '../reportView'
  import { columnLabel, runHref } from '../compareView'
  let { runs, config, view }: { runs: Run[]; config: MapComparison; view: ReportView } = $props()
  let key = $derived(config.key)
  let selectedCell = $derived.by(() => {
    const cell = view.params.get('cell.' + key)
    return cell && /^(?:[0-9]|1[0-4])$/.test(cell) ? Number(cell) : undefined
  })
  let ca = $derived(config.unit === '%Ctr-Cor')
  let columns = $derived(
    config.choices.map((choices, i) => {
      const requested = view.params.get(key + '.' + i)
      const found = choices.findIndex((row) => conditionId(row.main) === requested)
      const index = found < 0 ? config.defaults[i] : found
      return { index, current: choices[index], labels: mapLabels(choices) }
    }),
  )
  let position = $derived(
    selectedCell ??
      initialCell(
        columns.flatMap((c) => (c.current ? [c.current] : [])),
        ca ? 0 : 7,
      ),
  )
  let values = $derived(
    columns.flatMap(({ current }) => current?.points.flatMap((p) => (p ? [p.value] : [])) ?? []),
  )
  let min = $derived(Math.min(...values)),
    max = $derived(Math.max(...values))
  let different = $derived(
    new Set(columns.flatMap(({ current }) => (current ? [conditionId(current.main)] : []))).size > 1,
  )
  let side = $derived(view.params.get('side.' + key))
  let directions = $derived(
    regionDirections(
      columns.flatMap((c) => (c.current ? [c.current] : [])),
      side,
    ),
  )
</script>

<section class="compare-row map-compare">
  <h3>
    画面分布 <span>/</span>
    {config.metric} <small>{config.unit}</small>{#if different}<small class="attention">
        工况不同
      </small>{/if}
  </h3>
  <p class="map-help">切换测点或点选方格，同步查看各机型同一位置的读数。星号表示测点来自不同批次。</p>
  <MapDirection {directions} select={(s) => view.update({ ['side.' + key]: s })} />
  <div class="compare-grid">
    {#each columns as { index, current, labels }, i}
      {#if !current}
        <div class="missing">{columnLabel(runs, i)} · 该批次未测</div>
      {:else}
        <div class={['cell', { ca }]}>
          <h4><a href={runHref(runs[i])}>{columnLabel(runs, i)}</a></h4>
          <select
            value={index}
            aria-label={columnLabel(runs, i) + ' 画面分布条件'}
            onchange={(e) =>
              view.update({
                [key + '.' + i]: conditionId(config.choices[i][Number(e.currentTarget.value)].main),
              })}
          >
            {#each labels as label, n}
              <option value={n}>{label}</option>
            {/each}
          </select>
          <p>{condition(current.main)}</p>
          <RegionGrid
            {current}
            {position}
            direction={directions.current}
            {min}
            {max}
            change={(n) => view.update({ ['cell.' + key]: String(n) })}
          />
          <h5>第 {Math.floor(position / 5) + 1} 行，第 {(position % 5) + 1} 列</h5>
          <div class="region-details">
            {#each current.points.slice(position * 4, position * 4 + 4) as point, j}
              {#if point}
                {const test = $derived(point.test)}
                <Source
                  {...readingSource(test)}
                  desc={test.batchName ?? ''}
                  class={j === directions.current ? 'active-point' : ''}
                >
                  <small>{sides[j]}</small>{point.value}<small>
                    {test.date} · {timestamp(test.at)} ↗
                  </small>
                </Source>
              {:else}<span class="muted">{sides[j]} —</span>{/if}
            {/each}
          </div>
          {#each current.sources as test}
            {#if test.note || test.original || test.reprint || test.kind === 'description' || test.kind === 'pinned'}<p>
                <ReadingNote {test} />
              </p>{/if}
          {/each}
        </div>
      {/if}
    {/each}
  </div>
</section>

<style>
  .map-help {
    color: var(--muted);
    font-size: 13px;
    line-height: 1.6;
    margin-bottom: 16px;
  }
  .compare-grid {
    margin-top: 16px;
  }
  h4 {
    margin: 0 0 12px;
    font-size: 15px;
  }
  h5 {
    margin: 16px 0 0;
    font-weight: 500;
  }
  .cell {
    min-width: 0;
    overflow-wrap: anywhere;
    container-type: inline-size;
  }
  .cell :global(.map-grid) {
    height: 145px;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 4px;
  }
  .cell :global(.map-grid button) {
    font-size: clamp(10px, 4.9cqi, 17px);
    padding-inline: 0;
  }
  .ca :global(.map-grid button) {
    font-size: clamp(9px, 3.7cqi, 15px);
  }
  .region-details {
    padding-bottom: 0;
  }
  .region-details :global(a) {
    font-size: 14px;
    min-height: 26px;
  }
  .region-details :global(a small:last-of-type) {
    color: var(--accent);
  }
  @media (max-width: 710px) {
    .compare-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (min-width: 711px) and (max-width: 1279px) {
    .compare-grid {
      grid-auto-flow: row;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
