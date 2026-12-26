<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import Download from '@lucide/svelte/icons/download'
  import Play from '@lucide/svelte/icons/play'
  import { type Video, type Category, categories } from '../schema'
  import { indexCSV, searchVideo, sourceTimes, timestamp } from '../library'
  import { download } from './shared'
  import Collaboration from './Collaboration.svelte'
  import CategoryTabs from './CategoryTabs.svelte'
  import NoResults from './NoResults.svelte'
  import SearchField from './SearchField.svelte'
  import Source from './Source.svelte'
  let { videos }: { videos: Video[] } = $props()
  let q = $state('')
  let category = $state<Category | ''>('')
  let only = $state(true)
  let results = $derived(
    videos.filter(
      (v) =>
        (!category || v.category === category || v.devices.some((d) => d.category === category)) &&
        (!only || v.devices.length > 0) &&
        searchVideo(v, q),
    ),
  )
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
  <CategoryTabs {category} setCategory={(c) => (category = c)} />
  <SearchField value={q} set={(v) => (q = v)} placeholder="标题、型号、条件或 BV 号" />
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
  <label class="check"><input type="checkbox" bind:checked={only} />仅有实测数据</label>
</div>
<div class="video-list">
  {#each results as v (v.bvid)}
    {const times = $derived(sourceTimes(v))}
    {const start = $derived(times[0] ?? v.excludedAt ?? v.collaboration?.start ?? 0)}
    {const count = $derived(v.devices.filter((d) => d.reprint).length)}
    <article>
      <div><time>{v.date}</time><small>{categories[v.category]}</small></div>
      <div>
        <Source source={v} at={start}><h3>{v.title} <ArrowUpRight size={16} /></h3></Source>
        <Collaboration {v} />
        {#if v.excluded}<p>未录入 · {v.excluded}</p>
        {:else}
          {@render links(v, false)}
          {#if count}
            <details class="review-refs" open={!!q.trim()}>
              <summary>片中引用的历史汇总 · {count} 款</summary>{@render links(v, true)}
            </details>
          {/if}
        {/if}
        <small>{v.bvid}　·　{timestamp(v.duration)}</small>
      </div>
      <div class="times">
        {#each times.slice(0, 4) as t}<Source at={t} source={v} />{/each}
        {#if times.length > 4}
          <details>
            <summary>其余 {times.length - 4} 段</summary>{#each times.slice(4) as t}<Source
                at={t}
                source={v}
              />{/each}
          </details>
        {:else if !times.length}
          <Source source={v} at={start}><Play size={12} /> {timestamp(start)}</Source>
        {/if}
      </div>
    </article>
  {/each}
</div>
{#if !results.length}<NoResults
    caption="未找到匹配的原片"
    reset={() => {
      q = ''
      category = ''
      only = false
    }}
  />{/if}
