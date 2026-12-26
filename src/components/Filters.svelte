<script lang="ts">
  import { untrack } from 'svelte'
  import { metrics } from '../metrics'
  import { filterIds } from '../library'
  import type { Item } from '../schema'
  import type { Query } from './query'
  import Modal from './Modal.svelte'
  let {
    items,
    query,
    update,
    close,
  }: { items: Item[]; query: Query; update: (q: Partial<Query>) => void; close: () => void } = $props()
  let brand = $state(untrack(() => query.brand))
  let metric = $state(untrack(() => query.metric))
  let brands = $derived([...new Set(items.map((x) => x.brand))].sort())
  let ids = $derived([...new Set(items.flatMap(filterIds))])
  let amount = $derived(
    items.filter((x) => (!brand || x.brand === brand) && (!metric || filterIds(x).includes(metric)))
      .length,
  )
  function apply(e: SubmitEvent) {
    e.preventDefault()
    update({
      brand,
      metric,
      order: metric || query.order === 'high' || query.order === 'low' ? 'latest' : query.order,
    })
    close()
  }
</script>

<Modal label="筛选器材" {close}>
  <form onsubmit={apply}>
    <label>
      品牌
      <select bind:value={brand}>
        <option value="">全部品牌</option>
        {#each brands as b}<option value={b}>{b}</option>{/each}
      </select>
    </label>
    <label>
      包含指标
      <select bind:value={metric}>
        <option value="">所有指标</option>
        {#each ids as k}<option value={k}>
            {k.startsWith('map:')
              ? '画面分布 · ' + k.slice(4)
              : metrics[k].group + ' · ' + metrics[k].name}
          </option>{/each}
      </select>
    </label>
    <div class="actions">
      <button
        type="button"
        class="button"
        onclick={() => {
          brand = ''
          metric = ''
        }}
      >
        重置
      </button>
      <button class="button primary">显示 {amount} 款器材</button>
    </div>
  </form>
</Modal>
