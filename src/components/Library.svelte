<script lang="ts">
  import LayoutGrid from '@lucide/svelte/icons/layout-grid'
  import Rows3 from '@lucide/svelte/icons/rows-3'
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal'
  import ArrowDownWideNarrow from '@lucide/svelte/icons/arrow-down-wide-narrow'
  import X from '@lucide/svelte/icons/x'
  import { type Item, categories } from '../schema'
  import type { Pack } from '../data'
  import { metrics } from '../metrics'
  import { title, filterIds, filterMap, searchItem, byMetric } from '../library'
  import { clean, type Query } from './query'
  import type { Selection } from './shared'
  import Card from './Card.svelte'
  import MetaValue from './MetaValue.svelte'
  import CategoryTabs from './CategoryTabs.svelte'
  import Featured from './Featured.svelte'
  import Filters from './Filters.svelte'
  import NoResults from './NoResults.svelte'
  let {
    items,
    featured,
    selection,
    query,
    update,
    grid,
    setGrid,
  }: {
    items: Item[]
    featured: Pack['featured']
    selection: Selection
    query: Query
    update: (q: Partial<Query>) => void
    grid: boolean
    setGrid: (b: boolean) => void
  } = $props()
  let filter = $state(false)
  let { category, metric, brand, order, q } = $derived(query)
  let spatial = $derived(metric.startsWith('map:'))
  let categoryItems = $derived(
    items.filter((d) => (!category || category === d.category) && searchItem(d, q)),
  )
  let result = $derived.by(() => {
    const filtered = categoryItems.filter(
      (d) => (!brand || d.brand === brand) && (!metric || filterIds(d).includes(metric)),
    )
    const first = (d: Item) => byMetric(d, metric)[0].values[metric]
    if (order === 'oldest')
      filtered.sort(
        (a, b) =>
          Number(Boolean(a.reprint)) - Number(Boolean(b.reprint)) || a.date.localeCompare(b.date),
      )
    if (order === 'name') filtered.sort((a, b) => title(a).localeCompare(title(b)))
    if (metric && !spatial && (order === 'high' || order === 'low'))
      filtered.sort((a, b) => (order === 'high' ? -1 : 1) * (first(a) - first(b)))
    return filtered
  })
</script>

{#if !q}<Featured {items} {featured} />{/if}
<section id="library" class="library">
  <div class="section-head">
    <div>
      <h2>{q ? '搜索结果' : '器材库'}</h2>
      <span class="number">{result.length}</span>
    </div>
    <div class="view-tools">
      <label class="sort">
        <ArrowDownWideNarrow size={16} />
        <select
          aria-label="排序"
          value={order}
          onchange={(e) => update({ order: e.currentTarget.value as Query['order'] })}
        >
          <option value="latest">最新实测</option><option value="oldest">最早实测</option><option
            value="name"
          >
            名称 A–Z
          </option>
          {#if metric && !spatial}<option value="high">首项降序</option><option value="low">
              首项升序
            </option>{/if}
        </select>
      </label>
      <div class="switch">
        <button type="button" aria-label="网格视图" aria-pressed={grid} onclick={() => setGrid(true)}>
          <LayoutGrid />
        </button>
        <button type="button" aria-label="列表视图" aria-pressed={!grid} onclick={() => setGrid(false)}>
          <Rows3 />
        </button>
      </div>
    </div>
  </div>
  <div class="toolbar">
    <CategoryTabs
      {category}
      setCategory={(c) =>
        update({
          category: c,
          brand: '',
          metric: '',
          order: order === 'name' || order === 'oldest' ? order : 'latest',
        })}
    />
    <button
      class={['filter', { active: !!brand || !!metric }]}
      onclick={() => (filter = true)}
      aria-label="筛选器材"
    >
      <SlidersHorizontal size={16} /><span>筛选</span>
      {#if brand || metric}<strong>{Number(!!brand) + Number(!!metric)}</strong>{/if}
    </button>
  </div>
  {#if brand || metric || q}
    <div class="chips">
      {#if q}<button onclick={() => update({ q: '' })}>“{q}”<X size={15} /></button>{/if}
      {#if brand}<button onclick={() => update({ brand: '' })}>{brand}<X size={15} /></button>{/if}
      {#if metric}<button onclick={() => update({ metric: '', order: 'latest' })}>
          {spatial ? metric.slice(4) : metrics[metric].name}<X size={15} />
        </button>{/if}
      <button onclick={() => update(clean)}>清除全部</button>
    </div>
  {/if}
  {#if metric && !spatial}<div class="muted filtered-note">
      按各器材该指标首组数据展示，测试条件可能不同。请在对比页选定具体工况。
    </div>{/if}
  <div class={['cards', { rows: !grid }]} style:--items={result.length}>
    {#each result as item, i (item.id)}
      <div>
        <Card {item} {selection} index={i} {metric} />
        {#if spatial}
          {const map = $derived(filterMap(item, metric))}
          <div class="filtered-value">
            <small>画面分布 · {metric.slice(4)}</small><small>{map?.label}</small>
          </div>
        {:else if metric}
          {const test = $derived(byMetric(item, metric)[0])}
          <div class="filtered-value">
            <MetaValue id={metric} latest={item.key} {test} /><small>{test.label}</small>
          </div>
        {/if}
      </div>
    {/each}
  </div>
  {#if !result.length}<NoResults
      reset={() => update(clean)}
      caption={category ? '未找到匹配的' + categories[category] : undefined}
    />{/if}
  {#if filter}<Filters items={categoryItems} {query} {update} close={() => (filter = false)} />{/if}
</section>
