<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import Download from '@lucide/svelte/icons/download'
  import ListVideo from '@lucide/svelte/icons/list-video'
  import { type Video, type Category, categories } from '../schema'
  import type { ReportView } from '../reportView'
  import ClipIndex from './ClipIndex.svelte'
  import {
    indexCSV,
    searchVideo,
    pinAt,
    sourceTimes,
    timestamp,
    filterClips,
    sourceClips,
    sourceNotes,
  } from '../library'
  import { download } from './shared'
  import Collaboration from './Collaboration.svelte'
  import CategoryTabs from './CategoryTabs.svelte'
  import NoResults from './NoResults.svelte'
  import SearchField from './SearchField.svelte'
  import Source from './Source.svelte'
  let { videos, view }: { videos: Video[]; view: ReportView } = $props()
  let q = $derived(view.params.get('q') ?? '')
  let selected = $derived(view.params.get('category') ?? '')
  let category: Category | '' = $derived(
    Object.hasOwn(categories, selected) ? (selected as Category) : '',
  )
  let episode = $derived(videos.find((v) => v.bvid === view.params.get('clips') && v.devices.length))
  let results = $derived(
    videos.filter(
      (v) =>
        (!category || v.category === category || v.devices.some((d) => d.category === category)) &&
        v.devices.length > 0 &&
        searchVideo(v, q),
    ),
  )
  function openIndex(v: Video) {
    const query = q.trim()
    const focusNote = Boolean(
      query && !filterClips(sourceClips(v), query).length && filterClips(sourceNotes(v), query).length,
    )
    view.update({
      clips: v.bvid,
      find: focusNote ? query : undefined,
      track: focusNote ? 'notes' : undefined,
    })
  }
</script>

{#snippet links(v: Video, ref: boolean)}
  <div class="device-links">
    {#each v.devices.filter((d) => !!d.reprint === ref) as d (d.id + ':' + d.batch)}
      <a href={'#/device/' + d.id + '/' + v.bvid + '-' + d.batch}>
        {d.brand}
        {d.model}{#if v.devices.some((other) => other.id === d.id && other.batch !== d.batch)}
          · {d.batchName ?? '第 ' + d.batch + ' 组'}{/if}
        <ChevronRight size={13} />
      </a>
    {/each}
  </div>
{/snippet}
<div class="page-head">
  <h1>原片索引</h1>
  <p class="subtitle">只收录家硕在 B 站的实测。点击标题直达首个收录片段，用时间码逐段核对。</p>
</div>
<div class="toolbar source-filters">
  <CategoryTabs {category} setCategory={(c) => view.update({ category: c })} />
  <SearchField
    value={q}
    set={(v) => view.update({ q: v })}
    placeholder="标题、型号、条件、说明或 BV 号"
  />
</div>
<div class="between">
  <div class="index-actions">
    <span class="muted">{results.length} 期</span>
    <button
      class="link"
      disabled={!results.length}
      onclick={() => download('bilibilivideos.csv', indexCSV(results))}
    >
      <Download size={14} />导出片单
    </button>
  </div>
</div>
<div class="video-list">
  {#each results as v (v.bvid)}
    {const times = $derived(sourceTimes(v))}
    {const start = $derived(times[0])}
    {const count = $derived(v.devices.filter((d) => d.reprint).length)}
    <article>
      <div><time>{v.date}</time><small>{categories[v.category]}</small></div>
      <div>
        <Source source={v} at={start} reply={pinAt(v, start)}>
          <h3>{v.title} <ArrowUpRight size={16} /></h3>
        </Source>
        <Collaboration {v} />
        {@render links(v, false)}
        {#if count}
          <details class="review-refs" open={!!q.trim()}>
            <summary>片中引用的历史汇总 · {count} 款</summary>{@render links(v, true)}
          </details>
        {/if}
        <small>{v.bvid}　·　{timestamp(v.duration)}</small>
      </div>
      <div class="times">
        {#each times.slice(0, 4) as t}<Source at={t} source={v} reply={pinAt(v, t)} />{/each}
        <button
          class="link open-clips"
          aria-haspopup="dialog"
          aria-label={'片段目录 · ' + v.title}
          onclick={() => openIndex(v)}
        >
          <ListVideo size={16} />片段目录 · {times.length}
        </button>
      </div>
    </article>
  {/each}
</div>
{#if episode}
  {#key episode.bvid}
    <ClipIndex video={episode} {view} />
  {/key}
{/if}
{#if !results.length}<NoResults
    caption="未找到匹配的原片"
    reset={() => view.update({ q: undefined, category: undefined })}
  />{/if}
