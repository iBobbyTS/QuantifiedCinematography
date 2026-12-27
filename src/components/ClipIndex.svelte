<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import {
    condition,
    filterClips,
    pinAt,
    regionMetric,
    regionUnit,
    sourceClips,
    sourceNotes,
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
  let notes = $derived(sourceNotes(video))
  let showNotes = $derived(notes.length > 0 && view.params.get('track') === 'notes')
  let readings = $derived(filterClips(clips, filter))
  let explanations = $derived(filterClips(notes, filter))
  let hits = $derived(showNotes ? explanations : readings)
  let other = $derived(showNotes ? readings.length : explanations.length)
  type ClipEntry = ReturnType<typeof sourceClips>[number]['entries'][number]
  type NoteEntry = ReturnType<typeof sourceNotes>[number]['entries'][number]
  let list: HTMLElement
  function select(show: boolean) {
    view.update({ track: show ? 'notes' : undefined })
    list.scrollTop = 0
  }
  function change(find: string) {
    view.update({ find })
    list.scrollTop = 0
  }
</script>

{#snippet line(entry: ClipEntry | NoteEntry)}
  {#if 'note' in entry}
    {const n = $derived(entry.note)}
    {const r = $derived(entry.row)}
    {const d = $derived(entry.device)}
    <Source
      source={video}
      at={n.at}
      reply={n.rpid}
      class="clip-item clip-note"
      desc={title(d) + ' · ' + originLabels[n.origin ?? 'video']}
    >
      <strong>{title(d)}{d.batchName ? ' · ' + d.batchName : ''}</strong>
      <span class="clip-label">{originLabels[n.origin ?? 'video']}{r ? ' · ' + r.label : ''}</span>
      <span>{n.text}</span>
    </Source>
    {#if r && (r.at !== n.at || (r.kind === 'pinned' ? r.rpid : undefined) !== n.rpid)}
      <Source
        source={video}
        at={r.at}
        reply={r.kind === 'pinned' ? r.rpid : undefined}
        class="clip-related"
        desc={title(d) + ' · ' + r.label}
      >
        对应读数 {timestamp(r.at)}
        <ArrowUpRight size={12} />
      </Source>
    {/if}
  {:else}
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
          <span>{metrics[key].name} <b>{formatValue(n, metrics[key].unit)} {metrics[key].unit}</b></span>
        {/each}
        {#if r.roi}
          <span>{regionMetric(r)} · 画面分布 · {regionUnit(r)}</span>
        {/if}
      </span>
    </Source>
  {/if}
{/snippet}

<Modal
  label="实测片段目录"
  close={() => view.update({ clips: undefined, find: undefined, track: undefined })}
>
  <div class="clip-index">
    <p>
      <Source source={video} at={clips[0].at} reply={pinAt(video, clips[0].at)}>
        {video.title}
        <ArrowUpRight size={14} />
      </Source>
    </p>
    {#if notes.length}
      <div role="group" aria-label="片段内容" class="group-tabs">
        <button type="button" aria-pressed={!showNotes} onclick={() => select(false)}>实测读数</button>
        <button type="button" aria-pressed={showNotes} onclick={() => select(true)}>原片说明</button>
      </div>
    {/if}
    <SearchField
      value={filter}
      set={change}
      placeholder={showNotes ? '搜索说明、型号、时间或出处' : '搜索本期型号、工况、指标或读数'}
      focus
    />
    <div class="clip-count" aria-live="polite">
      {hits.length} / {showNotes ? notes.length : clips.length} 个片段
      {#if filter.trim() && other > 0}
        <button type="button" class="link" onclick={() => select(!showNotes)}>
          {showNotes ? '实测读数' : '原片说明'} · {other}
        </button>
      {/if}
    </div>
    <div class="clip-list" bind:this={list}>
      {#each hits as { at, entries } (showNotes + '-' + at)}
        <div class="clip">
          <Source
            source={video}
            {at}
            class="clip-time"
            reply={pinAt(
              entries.map((e) => ('note' in e ? e.note : e.row)),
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
        <p>
          未找到匹配的{showNotes ? '原片说明' : '实测读数'}。<button
            class="link"
            onclick={() => change('')}
          >
            清除搜索
          </button>
        </p>
      {/each}
    </div>
  </div>
</Modal>
