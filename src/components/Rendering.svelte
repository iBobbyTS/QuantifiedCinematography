<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import { columnLabel } from '../compareView'
  import { rendering, renderingProfiles } from '../colour'
  import { readingSource, condition, title, timestamp } from '../library'
  import { formatValue, metrics } from '../metrics'
  import type { ReportView } from '../reportView'
  import type { Run, Test } from '../schema'
  import Source from './Source.svelte'
  import ReadingNote from './ReadingNote.svelte'

  let {
    runs,
    keys,
    selected,
    view,
    metric,
  }: {
    runs: Run[]
    keys: string[]
    selected?: Test[]
    view?: ReportView
    metric?: string
  } = $props()
  let selections = $state<Record<number, string>>({})
  let profiles = $derived(renderingProfiles(runs, keys, selected))
  let comparing = $derived(runs.length > 1)
  let columns = $derived(
    profiles.choices.map((choices, i) => {
      const key = view ? view.params.get(comparing ? 'cri.' + i : 'cri') : selections[i]
      const row = choices.find((x) => x.key === key) ?? profiles.defaults[i]
      const sources: Test[] = []
      for (const item of Object.values(row?.fields ?? {})) {
        if (
          !sources.some(
            (t) => t.at === item.at && t.source.bvid === item.source.bvid && t.date === item.date,
          )
        )
          sources.push(item)
      }
      return { choices, row, sources }
    }),
  )
  let different = $derived(new Set(columns.flatMap(({ row }) => (row ? [row.key] : []))).size > 1)
  let minimum = $derived(
    Math.min(
      0,
      ...columns.flatMap(({ row }) => profiles.keys.map((k) => row?.fields[k]?.values[k] ?? 0)),
    ),
  )
  function select(i: number, key: string) {
    if (view) view.update({ [comparing ? 'cri.' + i : 'cri']: key })
    else selections[i] = key
  }
</script>

{#if profiles.keys.length > 1 && columns.some((x) => x.row)}
  <section class={['rendering', { comparing }]} aria-label="显色指数一览">
    <div class="profile-head">
      <h3>显色指数一览</h3>
      {#if different}<span class="attention">工况不同</span>{/if}
    </div>
    <p>各色条共用 {formatValue(minimum)} 到 100 的刻度，颜色仅用来区分色样。点击读数查看原片。</p>
    <div class="profile-grid" style:--profiles={columns.length}>
      {#each columns as { choices, row, sources }, i}
        <div class="cri-column">
          {#if comparing}<strong>{columnLabel(runs, i)}</strong>{/if}
          {#if row}
            {#if choices.length > 1}
              <select
                value={row.key}
                aria-label={title(runs[i]) + ' 显色工况' + (comparing ? ' 第' + (i + 1) + '列' : '')}
                onchange={(e) => select(i, e.currentTarget.value)}
              >
                {#each choices as option}
                  <option value={option.key}>{option.main.label} {condition(option.main)}</option>
                {/each}
              </select>
            {:else}
              <span class="fixed-condition">{row.main.label}</span>
            {/if}
            {#if row.main.conditions}<p>{condition(row.main)}</p>{/if}
            <div class="profile-legend">
              {#each sources as t, ordinal}
                <Source {...readingSource(t)} desc={t.batchName ?? ''}>
                  {#if sources.length > 1}<sup>{ordinal + 1}</sup>{/if}
                  {t.date} · {timestamp(t.at)}
                  <ArrowUpRight size={12} />
                </Source>
              {/each}
            </div>
            <div class="profile-bars">
              {#each profiles.keys as key}
                {const t = $derived(row.fields[key])}
                {const label = $derived(metrics[key].short.replace(/^CRI /, ''))}
                {#if t}
                  {const v = $derived(t.values[key])}
                  <Source
                    class={'sample' + (metric === key ? ' current' : '')}
                    {...readingSource(t)}
                    desc={title(runs[i]) + ' · ' + t.label + ' · ' + metrics[key].name + ' · ' + t.date}
                  >
                    <span>{label}</span>
                    <i aria-hidden="true">
                      <b
                        style:left={(100 * (Math.min(v, 0) - minimum)) / (100 - minimum) + '%'}
                        style:width={(100 * Math.abs(v)) / (100 - minimum) + '%'}
                        style:background={rendering[key]}
                      ></b>
                      {#if minimum < 0}<em style:left={(-100 * minimum) / (100 - minimum) + '%'}
                        ></em>{/if}
                    </i>
                    <strong>
                      {formatValue(v)}{#if sources.length > 1}<sup>
                          {sources.findIndex(
                            (x) => x.date === t.date && x.source.bvid === t.source.bvid && x.at === t.at,
                          ) + 1}
                        </sup>{/if}
                    </strong>
                  </Source>
                {:else}<div class="unread">{label}<span>未测</span></div>{/if}
              {/each}
            </div>
            <div class="profile-notes">
              {#each [...row.notes.values()] as test}
                <div class="profile-note">
                  <ReadingNote {test} />
                </div>
              {/each}
            </div>
          {:else}
            <p>该批次未测</p>
          {/if}
        </div>
      {/each}
    </div>
  </section>
{/if}

<style>
  .rendering {
    margin: 22px 0;
    padding: clamp(16px, 2.1vw, 24px);
    border: 1px solid var(--line);
    background: var(--bg);
    border-radius: 12px;
    container-type: inline-size;
  }
  .comparing {
    background: var(--surface);
  }
  .profile-head,
  .profile-legend {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }
  .profile-legend {
    margin: 8px 0 14px;
    font-size: 12px;
    font-family: var(--mono);
  }
  .profile-legend :global(.source) {
    color: var(--muted);
  }
  .profile-legend :global(.source:hover) {
    color: var(--accent);
  }
  p,
  .profile-note {
    margin: 6px 0;
    color: var(--muted);
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .profile-grid {
    display: grid;
    grid-template-columns: repeat(var(--profiles), minmax(0, 1fr));
    gap: 20px 28px;
    margin-top: 18px;
  }
  .cri-column {
    min-width: 0;
  }
  @supports (grid-template-rows: subgrid) {
    .comparing .cri-column {
      display: grid;
      grid-row: span 6;
      grid-template-rows: subgrid;
      grid-template-columns: minmax(0, 1fr);
      row-gap: 0;
    }
    .comparing .cri-column > .profile-legend {
      grid-row: 4;
    }
    .comparing .cri-column > .profile-bars {
      grid-row: 5;
    }
    .comparing .cri-column > .profile-notes {
      grid-row: 6;
    }
    .comparing .profile-grid {
      row-gap: 0;
    }
    .comparing .profile-notes {
      padding-bottom: 12px;
    }
  }
  .cri-column > strong {
    display: block;
    margin-bottom: 10px;
    overflow-wrap: anywhere;
  }
  .fixed-condition,
  select {
    display: block;
    width: min(100%, 32rem);
    height: 38px;
    font-size: 14px;
  }
  .fixed-condition {
    display: flex;
    align-items: center;
    font-weight: 600;
    height: auto;
    min-height: 38px;
  }
  .comparing .fixed-condition {
    min-height: 38px;
  }
  .profile-bars {
    display: grid;
    column-gap: clamp(24px, 6cqw, 90px);
  }
  .unread,
  .profile-bars :global(.sample) {
    display: grid;
    align-items: center;
    grid-template-columns: 2.2em minmax(0, 1fr) auto;
    gap: 10px;
    padding: 6px 4px;
    min-height: 33px;
    color: var(--muted);
    font: 500 13px/1.4 var(--mono);
    border-radius: 5px;
  }
  .unread span {
    grid-column: 3;
    font: 12px var(--font);
  }
  .profile-bars :global(.sample strong) {
    color: var(--fg);
    text-align: right;
    min-width: 4.4em;
    font-weight: 500;
  }
  sup {
    font-size: 10px;
    margin: 0 2px;
    color: var(--accent);
  }
  .profile-bars :global(.current) {
    background: var(--soft);
    color: var(--accent);
  }
  .profile-bars :global(.sample:hover),
  .profile-bars :global(.sample:focus-visible) {
    color: var(--fg);
    background: var(--raised);
  }
  i {
    position: relative;
    background: var(--line);
    height: 9px;
    border-radius: 3px;
  }
  i b {
    position: absolute;
    top: 0;
    height: 100%;
    border-radius: 3px;
    box-shadow: inset 0 0 0 1px #7772;
  }
  i em {
    position: absolute;
    top: -3px;
    width: 1px;
    height: 15px;
    background: var(--fg);
  }
  @container (min-width:550px) {
    .rendering:not(.comparing) .profile-bars {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-auto-flow: column;
      grid-template-rows: repeat(8, auto);
    }
  }
  @container (max-width:900px) {
    .profile-grid {
      grid-template-columns: repeat(min(var(--profiles), 2), minmax(0, 1fr));
    }
  }
  @container (max-width:452px) {
    .profile-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @container (max-width:300px) {
    .profile-bars :global(.sample),
    .unread {
      gap: 5px;
      font-size: 12px;
    }
  }
</style>
