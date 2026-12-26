<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import { title, searchItem } from '../library'
  import { categories, type Item } from '../schema'
  import Modal from './Modal.svelte'
  import Photo from './Photo.svelte'
  import SearchField from './SearchField.svelte'
  let {
    items,
    label,
    onChoose,
    close,
    exclude = [],
  }: {
    items: Item[]
    label: string
    onChoose: (d: Item) => void
    close: () => void
    exclude?: string[]
  } = $props()
  let q = $state('')
  let results = $derived(items.filter((d) => !exclude.includes(d.id) && searchItem(d, q)))
</script>

<Modal {label} {close}>
  <SearchField focus value={q} set={(s) => (q = s)} />
  <div class="picker-list">
    {#each results as d (d.id)}
      <button
        onclick={() => {
          onChoose(d)
          close()
        }}
      >
        <Photo item={d} />
        <span>{title(d)}<small>{categories[d.category]} · {d.runs.length} 组记录</small></span>
        <ArrowUpRight size={17} />
      </button>
    {:else}
      <p class="muted">没有其他匹配的器材</p>
    {/each}
  </div>
</Modal>
