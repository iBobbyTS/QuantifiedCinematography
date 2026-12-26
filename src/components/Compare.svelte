<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus'
  import X from '@lucide/svelte/icons/x'
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import Info from '@lucide/svelte/icons/info'
  import Download from '@lucide/svelte/icons/download'
  import GitCompareArrows from '@lucide/svelte/icons/git-compare-arrows'
  import { historyPair, title, selectRun, csv } from '../library'
  import type { Item } from '../schema'
  import { download, type Selection } from './shared'
  import RunPicker from './RunPicker.svelte'
  import Photo from './Photo.svelte'
  import Picker from './Picker.svelte'
  import CompareRows from './CompareRows.svelte'
  let {
    items,
    chosen,
    selection,
    clear,
  }: { items: Item[]; chosen: Item[]; selection: Selection; clear: () => void } = $props()
  let adding = $state(false),
    showHistory = $state(false),
    all = $state(false)
  let versions = $state<Record<string, string>>({})
  let pair = $derived(showHistory && chosen[0]?.runs.length > 1)
  let entries = $derived(pair ? [chosen[0], chosen[0]] : chosen)
  const key = (d: Item, i: number) => (pair ? d.id + '-' + i : d.id)
  let defaults = $derived(pair ? historyPair(chosen[0]) : [])
  let runs = $derived(
    entries.map((d, i) => selectRun(d, versions[key(d, i)] ?? (pair ? defaults[i].key : ''))),
  )
  let choices = $derived(
    [...items].sort(
      (a, b) => Number(b.category === chosen[0]?.category) - Number(a.category === chosen[0]?.category),
    ),
  )
</script>

<div class="crumbs"><a href="#/"><ArrowLeft size={16} />器材库</a></div>
<div class="section-head">
  <h1>数据对比</h1>
  <div class="actions">
    {#if chosen.length}
      <button
        class="link"
        onclick={() => {
          showHistory = false
          clear()
        }}
      >
        清空
      </button>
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
<p class="subtitle">选择最多四款器材。每项可独立切换拍摄条件，单击读数回看测试。</p>
{#if chosen[0]?.runs.length > 1}
  <div class="tabs compare-switch">
    <button aria-pressed={!pair} onclick={() => (showHistory = false)}>器材对比</button>
    <button aria-pressed={pair} onclick={() => (showHistory = true)}>
      {title(chosen[0])} · 历史对比
    </button>
  </div>
{/if}
{#if pair}<p class="report-explain">
    历史对比优先选择近期有相同工况和指标的两组记录。可分别切换批次，核对各行的测试条件。
  </p>{/if}
<div class="compare-top">
  {#each entries as d, i (key(d, i))}
    <div>
      <Photo item={d} />
      <div>
        <a href={'#/device/' + d.id}>{title(d)}</a>
        <RunPicker
          item={d}
          value={runs[i] === d ? '' : runs[i].key}
          onChange={(v) => (versions[key(d, i)] = v)}
        />
      </div>
      {#if !pair}<button
          aria-label={'移出对比 ' + title(d)}
          class="icon"
          onclick={() => {
            showHistory = false
            selection.toggle(d.id)
          }}
        >
          <X />
        </button>{/if}
    </div>
  {/each}
  {#if !pair && entries.length < 4}<button onclick={() => (adding = true)}><Plus />添加器材</button>{/if}
</div>
{#if entries.length >= 2}
  <div class="between">
    <p class="hint"><Info size={16} />条形长度代表读数绝对值。不同模式、机身与测试距离会影响可比性。</p>
    <div class="tabs">
      <button aria-pressed={!all} onclick={() => (all = false)}>共同指标</button>
      <button aria-pressed={all} onclick={() => (all = true)}>全部指标</button>
    </div>
  </div>
  {#key runs.map((r) => r.id + r.key + ('runs' in r ? 'default' : '')).join('/')}
    <CompareRows {runs} {all} />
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
    exclude={selection.selected}
    items={choices}
    onChoose={(d) => selection.toggle(d.id)}
    close={() => (adding = false)}
  />{/if}
