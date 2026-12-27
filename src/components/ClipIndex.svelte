<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import {
    condition,
    filterClips,
    pinAt,
    regionMetric,
    regionUnit,
    sourceClips,
    timestamp,
    title,
  } from '../library'
  import { formatValue, metrics } from '../metrics'
  import { originLabels, type Video } from '../schema'
  import type { ReportView } from '../reportView'
  import Modal from './Modal.svelte'
  import Source from './Source.svelte'
  import SearchField from './SearchField.svelte'

  let { video, view }: { video: Video; view: ReportView } = $props()
  let filter = $derived(view.params.get('find') ?? '')
  let clips = $derived(sourceClips(video))
  let hits = $derived(filterClips(clips, filter))
  type ClipEntry = ReturnType<typeof sourceClips>[number]['entries'][number]
  let list: HTMLElement
  function change(find: string) {
    view.update({ find })
    list.scrollTop = 0
  }
</script>

{#snippet line(entry: ClipEntry)}
  {const r = $derived(entry.row)}
  {const d = $derived(entry.device)}
  <Source
    source={video}
    at={r.at}
    reply={r.kind === 'pinned' ? r.rpid : undefined}
    class="clip-item"
    desc={title(d) + ' · ' + r.label}
  >
    <strong>{title(d)}{d.batchName ? ' · ' + d.batchName : ''}</strong>
    <span class="clip-label">
      {r.label}{r.conditions ? ' · ' + condition(r) : ''}
      {#if d.reprint && !d.batchName?.includes('历史汇总')}
        · 历史汇总{/if}
      {#if r.kind === 'subtitle'}
        · 画面字幕{:else if r.kind === 'voice'}
        · 原片口播{:else if r.kind === 'pinned' || r.kind === 'description'}
        · {originLabels[r.kind]}{/if}
    </span>
    <span class="clip-values">
      {#each Object.entries(r.values) as [key, n]}
        <span>{metrics[key].name} <b>{formatValue(n)} {metrics[key].unit}</b></span>
      {/each}
      {#if r.roi}
        <span>{regionMetric(r)} · 画面分布 · {regionUnit(r)}</span>
      {/if}
    </span>
  </Source>
{/snippet}

<Modal label="实测片段目录" close={() => view.update({ clips: undefined, find: undefined })}>
  <div class="clip-index">
    <p>
      <Source source={video} at={clips[0].at} reply={pinAt(video, clips[0].at)}>
        {video.title}
        <ArrowUpRight size={14} />
      </Source>
    </p>
    <SearchField value={filter} set={change} placeholder="搜索本期型号、工况、指标或读数" focus />
    <div class="clip-count" aria-live="polite">
      {hits.length} / {clips.length} 个片段
    </div>
    <div class="clip-list" bind:this={list}>
      {#each hits as { at, entries } (at)}
        <div class="clip">
          <Source
            source={video}
            {at}
            class="clip-time"
            reply={pinAt(
              entries.map((e) => e.row),
              at,
            )}
          >
            {timestamp(at)}<ArrowUpRight size={12} />
          </Source>
          <div>
            {@render line(entries[0])}
            {#if entries.length > 1}
              <details>
                <summary>同一时间点的其余 {entries.length - 1} 组</summary>
                {#each entries.slice(1) as entry}
                  {@render line(entry)}
                {/each}
              </details>
            {/if}
          </div>
        </div>
      {:else}
        <p>本期未找到匹配的片段。<button class="link" onclick={() => change('')}>清除搜索</button></p>
      {/each}
    </div>
  </div>
</Modal>
