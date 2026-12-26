<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import Bookmark from '@lucide/svelte/icons/bookmark'
  import History from '@lucide/svelte/icons/rotate-ccw-clock'
  import Link2 from '@lucide/svelte/icons/link-horizontal'
  import Check from '@lucide/svelte/icons/check'
  import Download from '@lucide/svelte/icons/download'
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import { onDestroy } from 'svelte'
  import { categories, originLabels, type Item } from '../schema'
  import { title, metricIds, runLabel, selectRun, valueCount, sourceURL, csv } from '../library'
  import type { ReportView } from '../reportView'
  import { type Selection, download } from './shared'
  import Photo from './Photo.svelte'
  import Source from './Source.svelte'
  import RunPicker from './RunPicker.svelte'
  import CompareButton from './CompareButton.svelte'
  import ReportData from './ReportData.svelte'
  import VideoLine from './VideoLine.svelte'
  let {
    item,
    runKey,
    view,
    selection,
    saved,
    mark,
  }: {
    item: Item
    runKey: string
    view: ReportView
    selection: Selection
    saved: boolean
    mark: () => void
  } = $props()
  let run = $derived(selectRun(item, runKey))
  let copied = $state(false),
    expanded = $state(false),
    copyError = $state(false)
  let timeout: ReturnType<typeof setTimeout>
  onDestroy(() => clearTimeout(timeout))
  function go(s: string) {
    const target = selectRun(item, s)
    const key = view.params.get('metric')
    const next = new URLSearchParams()
    if (key && metricIds(target).includes(key)) next.set('metric', key)
    if (view.params.get('view') === 'table') next.set('view', 'table')
    location.hash = '/device/' + item.id + (s ? '/' + s : '') + (next.size ? '?' + next.toString() : '')
  }
  let sources = $derived(run === item ? item.runs : [run])
  let primary = $derived(run === item ? item.runs.find((r) => r.key === item.key)! : run)
  let times = $derived([...new Set(primary.tests.map((t) => t.at))].sort((a, b) => a - b))
  let cover = $derived(
    run.cover !== undefined ? run : (item.runs.find((x) => x.cover !== undefined) ?? run),
  )
  async function share() {
    try {
      await navigator.clipboard.writeText(location.href)
      copyError = false
      copied = true
      clearTimeout(timeout)
      timeout = setTimeout(() => (copied = false), 2000)
    } catch {
      copyError = true
    }
  }
</script>

<div class="crumbs">
  <a href="#/"><ArrowLeft size={16} />器材库</a><ChevronRight size={14} />{categories[item.category]}
</div>
<header class="detail-top">
  <div class="detail-photo">
    <Photo item={cover} lazy={false} />
    {#if cover.cover !== undefined}<Source
        source={cover.source}
        at={cover.cover}
        class="image-link"
      />{/if}
  </div>
  <div class="detail-intro">
    <div class="eyebrow"><span class="signal"></span>{item.type}<i></i>{item.runs.length} 组记录</div>
    <h1>{title(item)}</h1>
    <p>
      <Source source={primary.source} at={times[0]}>
        {primary.source.title}
        <ArrowUpRight size={14} />
      </Source>
    </p>
    {#if primary.summary && primary.summaryAt?.length}
      <p class="author-summary">
        作者说明 · {primary.summary}
        {#each primary.summaryAt as at}<Source {at} source={primary.source} desc="作者说明" />{/each}
      </p>
    {/if}
    <div class="citations">
      <span>本片测点</span>
      {#each times.slice(0, expanded ? undefined : 6) as t}<Source
          at={t}
          source={primary.source}
        />{/each}
      {#if times.length > 6}
        <button class="link" onclick={() => (expanded = !expanded)} aria-expanded={expanded}>
          {expanded ? '收起' : '其余 ' + (times.length - 6) + ' 段'}
        </button>
      {/if}
    </div>
    <div class="actions">
      <CompareButton {item} {selection} />
      <button
        class="icon border"
        aria-label={saved ? '取消收藏' : '收藏'}
        aria-pressed={saved}
        onclick={mark}
      >
        <Bookmark fill={saved ? 'currentColor' : 'none'} />
      </button>
      <button
        type="button"
        class="icon border"
        aria-label="复制页面链接"
        title="复制页面链接"
        onclick={share}
      >
        {#if copied}<Check />{:else}<Link2 />{/if}
      </button>
      {#if copied}<small role="status">已复制</small>{/if}
    </div>
    {#if copyError}{#key view}<input
          readonly
          value={location.href}
          onfocus={(e) => e.currentTarget.select()}
          aria-label="复制此链接"
        />{/key}{/if}
  </div>
</header>
<div id="results" class="report-tools">
  <div>
    <History size={17} />
    <RunPicker {item} value={run === item ? '' : run.key} onChange={go} />
    <span class="muted">{valueCount(run)} 个读数</span>
  </div>
  <button
    class="button"
    onclick={() => download(run.id + '-' + (run === item ? 'latest' : run.key) + '.csv', csv([run]))}
  >
    <Download size={16} />导出 CSV
  </button>
</div>
<p class="report-explain">
  {run === item
    ? '各指标按测试条件分别取最新值。新一轮未测的项目沿用历史记录，读数旁标明日期和原片时间。'
    : '仅显示选中批次的测量结果。'} 未标明实测日期时使用发布日期。
  {#if run.tests.some((t) => t.reprint)}
    标为“历史汇总”的数据来自片中引用的表格，发布日期不代表复测日期。{/if}
</p>
{#key item.id + runKey}<ReportData {run} {view} />{/key}
<div class="supplement">
  {#if run.remarks.length}
    <section class="panel">
      <h2>原片说明与片段</h2>
      {#each run.remarks as n}
        <div class="note">
          <Source source={n.source} at={n.at} reply={n.rpid} />
          <p>
            {#if n.origin && n.origin !== 'video'}{originLabels[n.origin]} ·
            {/if}{n.text}
          </p>
        </div>
      {/each}
    </section>
  {/if}
  <section class="panel">
    <h2>测试记录与原片</h2>
    {#each sources as r (r.key)}
      {const start = $derived(Math.min(...r.tests.map((t) => t.at)))}
      <div class="record">
        <div>
          <a href={sourceURL(r.source, start)} target="_blank" rel="noreferrer">{runLabel(r)}</a>
          <button class="link" onclick={() => go(run === item ? r.key : '')}>
            {run === item ? '查看本次' : '返回逐项最新'}
          </button>
        </div>
        <VideoLine v={r.source} at={start} />
      </div>
    {/each}
  </section>
</div>
