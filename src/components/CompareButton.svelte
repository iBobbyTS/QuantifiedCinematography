<script lang="ts">
  import Check from '@lucide/svelte/icons/check'
  import Plus from '@lucide/svelte/icons/plus'
  import { title } from '../library'
  import type { Item } from '../schema'
  import type { Selection } from './shared'
  let {
    item,
    selection,
    compact = false,
  }: { item: Item; selection: Selection; compact?: boolean } = $props()
  let active = $derived(selection.selected.includes(item.id))
  let Icon = $derived(active ? Check : Plus)
  let action = $derived(active ? '移出对比' : '加入对比')
</script>

<button
  class={compact ? 'add-compare' : 'button'}
  type="button"
  aria-label={action + ' ' + title(item)}
  aria-pressed={active}
  title={action}
  onclick={() => selection.toggle(item.id)}
>
  <Icon size={compact ? 18 : 16} />
  {#if !compact}{action}{/if}
</button>
