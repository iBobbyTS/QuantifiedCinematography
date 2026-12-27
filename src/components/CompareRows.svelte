<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import Info from '@lucide/svelte/icons/info'
  import { readingSource, conditionId, byMetric, metricIds, condition, timestamp } from '../library'
  import { durationLabel, metrics, formatValue } from '../metrics'
  import type { Run, Test } from '../schema'
  import { mapComparisons } from '../regions'
  import CompareMaps from './CompareMaps.svelte'
  import CompareCurves from './CompareCurves.svelte'
  import ColourSamples from './ColourSamples.svelte'
  import Rendering from './Rendering.svelte'
  import Chromaticity from './Chromaticity.svelte'
  import { isCri } from '../colour'
  import ReadingNote from './ReadingNote.svelte'
  import Track from './Track.svelte'
  import Source from './Source.svelte'
  import type { ReportView } from '../reportView'
  import { columnLabel } from '../compareView'
  let { runs, all, view }: { runs: Run[]; all: boolean; view: ReportView } = $props()
  let group = $derived(view.params.get('group') ?? '')
  let splitCri = $derived(view.params.get('split') === '1')
  let ids = $derived([...new Set(runs.flatMap(metricIds))])
  let available = $derived(all ? ids : ids.filter((k) => runs.every((r) => byMetric(r, k).length)))
  let maps = $derived(mapComparisons(runs, all))
  let groups = $derived([
    ...new Set(available.map((k) => metrics[k].group)),
    ...(maps.length ? ['画面分布'] : []),
  ])
  let active = $derived(groups.includes(group) ? group : '')
  let keys = $derived(available.filter((k) => !active || metrics[k].group === active))
  let profiles = $derived(keys.filter(isCri).length > 1)
  let separate = $derived(profiles && !splitCri ? keys.filter((k) => !isCri(k)) : keys)
  function compare(id: string) {
    const tests = runs.map((r) => byMetric(r, id))
    const matched = tests[0]
      .map(conditionId)
      .find((c) => tests.every((rows) => rows.some((t) => conditionId(t) === c)))
    const options = tests.map((choices, i) => {
      const key = 'field.' + id + '.' + i
      const requested = view.params.get(key)
      const target = choices.findIndex((t) => conditionId(t) === requested)
      const index =
        target >= 0 ? target : matched ? choices.findIndex((t) => conditionId(t) === matched) : 0
      const t: Test | undefined = choices[index] ?? choices[0]
      return { key, choices, index, t }
    })
    const values = options.flatMap(({ t }) => (t ? [t.values[id]] : []))
    const low = Math.min(0, ...values)
    const high = Math.max(0, ...values)
    const different = new Set(options.flatMap(({ t }) => (t ? [conditionId(t)] : []))).size > 1
    return { options, low, high, different }
  }
</script>

{#if !keys.length && !maps.length}
  <div class="empty">
    <Info />
    <h3>{all ? '当前批次没有可并排展示的读数' : '当前批次没有共同指标'}</h3>
    <p>
      {all
        ? '可在器材详情查看未标单位的原图测点。'
        : '选择「全部指标」查看各自的实测，或更换器材与批次。'}
    </p>
  </div>
{:else}
  <div class="compare-rows">
    {#if groups.length > 1}
      <div class="group-tabs" role="group" aria-label="对比指标分类">
        {#each ['', ...groups] as g}<button
            type="button"
            aria-pressed={active === g}
            onclick={() => view.update({ group: g })}
          >
            {g || '全部分类'}
          </button>{/each}
      </div>
    {/if}
    <CompareCurves {runs} ids={keys} {view} />
    {#if !active || active === '画面分布'}
      {#each maps as config (config.key)}
        <CompareMaps {runs} {config} {view} />
      {/each}
    {/if}
    {#if keys.some((k) => k === 'hue' || k === 'sat')}<ColourSamples {runs} {all} />{/if}
    {#if keys.includes('ciex') && keys.includes('ciey')}<Chromaticity {runs} {all} />{/if}
    {#if profiles}
      <Rendering {runs} {keys} {view} />
      <label class="check">
        <input
          type="checkbox"
          checked={splitCri}
          onchange={(e) => view.update({ split: e.currentTarget.checked ? '1' : undefined })}
        />逐项选择显色指数的对比工况
      </label>
    {/if}
    {#each separate as id (id)}
      {const m = $derived(metrics[id])}
      {const { options, low, high, different } = $derived(compare(id))}
      <section class="compare-row">
        <h3>
          {m.group} <span>/</span>
          {m.name} <small>{m.unit}</small>{#if different}<small class="attention">工况不同</small>{/if}
        </h3>
        <div class="compare-grid">
          {#each options as { key, choices, index, t }, i (key)}
            {#if !t}<div class="missing">该批次未测</div>
            {:else}
              {const v = $derived(t.values[id])}
              <div class="cell">
                <small>{columnLabel(runs, i)}</small>
                <Source {...readingSource(t)} class="value">
                  {formatValue(v, m.unit)} <small>{m.unit}</small>
                  {#if durationLabel(m.unit, v)}<small class="duration-label">
                      {durationLabel(m.unit, v)}
                    </small>{/if}
                </Source>
                <Track value={v} {low} {high} />
                <select
                  value={index}
                  aria-label={columnLabel(runs, i) + ' ' + m.name + ' 条件'}
                  onchange={(e) =>
                    view.update({ [key]: conditionId(choices[Number(e.currentTarget.value)]) })}
                >
                  {#each choices as x, j}<option value={j}>{x.label} {condition(x)}</option>{/each}
                </select>
                <p>{condition(t)}<ReadingNote test={t} /></p>
                <Source {...readingSource(t)}>
                  {t.date} · {timestamp(t.at)}
                  <ArrowUpRight size={13} />
                </Source>
              </div>
            {/if}
          {/each}
        </div>
      </section>
    {/each}
  </div>
{/if}
