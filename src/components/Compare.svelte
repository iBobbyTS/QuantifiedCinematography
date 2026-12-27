<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus'
  import X from '@lucide/svelte/icons/x'
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import Info from '@lucide/svelte/icons/info'
  import Download from '@lucide/svelte/icons/download'
  import GitCompareArrows from '@lucide/svelte/icons/git-compare-arrows'
  import { title, csv } from '../library'
  import { comparisonView, comparisonHref, resetComparison, runHref } from '../compareView'
  import type { ReportView } from '../reportView'
  import ShareLink from './ShareLink.svelte'
  import type { Item } from '../schema'
  import { download, type Selection } from './shared'
  import RunPicker from './RunPicker.svelte'
  import Photo from './Photo.svelte'
  import Picker from './Picker.svelte'
  import CompareRows from './CompareRows.svelte'
  let {
    items,
    personal,
    view,
    selection,
    clear,
  }: { items: Item[]; personal: Item[]; view: ReportView; selection: Selection; clear: () => void } =
    $props()
  let adding = $state(false)
  let { chosen, entries, runs, pair, linked, invalid } = $derived(
    comparisonView(view.params, items, personal),
  )
  let all = $derived(view.params.get('all') === '1')
  const key = (d: Item, i: number) => (pair ? d.id + '-' + i : d.id)
  let ids = $derived(chosen.map((d) => d.id))
  function changeBatch(i: number, value: string) {
    const next = new URLSearchParams(view.params)
    for (const k of [...next.keys()]) {
      if (!/^(history|items|all|run[0-3]|group)$/.test(k)) next.delete(k)
    }
    next.set('run' + i, value || 'latest')
    resetComparison(view, Object.fromEntries(next))
  }
  function toggle(id: string) {
    if (!linked) {
      selection.toggle(id)
      resetComparison(view, {})
    } else {
      const next = ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id]
      resetComparison(view, { items: next.join(',') || undefined })
    }
  }
  function backToDevices() {
    resetComparison(view, {
      items: view.params.get('items') ?? (personal.length ? undefined : chosen[0]?.id),
    })
  }
  let choices = $derived(
    [...items].sort(
      (a, b) => Number(b.category === chosen[0]?.category) - Number(a.category === chosen[0]?.category),
    ),
  )
</script>

<div class="crumbs">
  <a href="#/"><ArrowLeft size={16} />器材库</a>
  {#if pair && chosen.length}<a href={'#/device/' + chosen[0].id}>{title(chosen[0])}</a>{/if}
  {#if linked}<a href="#/compare">我的对比栏</a>{/if}
</div>
<div class="section-head">
  <h1>数据对比</h1>
  <div class="actions">
    {#if chosen.length && !invalid}
      {#if !pair}<button
          class="link"
          onclick={() => {
            if (!linked) clear()
            resetComparison(view, {})
          }}
        >
          {linked ? '退出链接' : '清空'}
        </button>{/if}
      {#if runs.length >= 2}
        <ShareLink href={comparisonHref(view.params, runs)} label="复制对比链接" />
      {/if}
      <button
        class="button"
        title="导出所选批次的全部数据"
        onclick={() => download('comparison.csv', csv(runs))}
      >
        <Download size={16} />导出批次
      </button>
    {/if}
  </div>
</div>
{#if invalid}
  <div class="empty" role="status">
    <h2>找不到链接中的器材或批次</h2>
    <p>本机新增的记录只保存在录入时使用的浏览器中。</p>
    <a href="#/compare" class="button">返回我的对比栏</a>
  </div>
{:else}
  <p class="subtitle">
    {pair
      ? '分别选择两次测试，点击读数回看原片。'
      : '选择最多四款器材。每项可独立切换拍摄条件，单击读数回看测试。'}
  </p>
  {#if chosen[0]?.runs.length > 1}
    <div class="tabs compare-switch">
      <button aria-pressed={!pair} onclick={() => pair && backToDevices()}>器材对比</button>
      <button
        aria-pressed={pair}
        onclick={() =>
          !pair &&
          resetComparison(view, { history: chosen[0].id, items: view.params.get('items') ?? undefined })}
      >
        {title(chosen[0])} · 历史对比
      </button>
    </div>
  {/if}
  <div class="compare-top">
    {#each entries as d, i (key(d, i))}
      <div>
        <Photo item={d} />
        <div>
          <a href={runHref(runs[i])}>{title(d)}</a>
          <RunPicker
            item={d}
            value={runs[i] === d ? '' : runs[i].key}
            onChange={(v) => changeBatch(i, v)}
          />
        </div>
        {#if !pair}<button aria-label={'移出对比 ' + title(d)} class="icon" onclick={() => toggle(d.id)}>
            <X />
          </button>{/if}
      </div>
    {/each}
    {#if !pair && entries.length < 4}<button onclick={() => (adding = true)}>
        <Plus />添加器材
      </button>{/if}
  </div>
  {#if entries.length >= 2}
    <div class="between">
      <p class="hint"><Info size={16} />条形长度表示读数绝对值。可在各列选择测试条件。</p>
      <div class="tabs">
        <button aria-pressed={!all} onclick={() => view.update({ all: undefined })}>共同指标</button>
        <button aria-pressed={all} onclick={() => view.update({ all: '1' })}>全部指标</button>
      </div>
    </div>
    {#key runs.map((r) => r.id + r.key + ('runs' in r ? 'default' : '')).join('/')}
      <CompareRows {runs} {all} {view} />
    {/key}
  {:else}
    <div class="empty">
      <GitCompareArrows size={30} />
      <h3>{entries.length ? '再选择一款器材' : '选择要对比的器材'}</h3>
      <p>同类器材的共同指标更便于对照。</p>
    </div>
  {/if}
  {#if adding}<Picker
      label="添加对比器材"
      exclude={ids}
      items={choices}
      onChoose={(d) => toggle(d.id)}
      close={() => (adding = false)}
    />{/if}
{/if}
