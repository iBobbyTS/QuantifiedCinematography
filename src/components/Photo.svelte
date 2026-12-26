<script lang="ts">
  import type { Item, Run } from '../schema'
  import { icons } from './shared'
  import { still, title } from '../library'
  let { item, lazy = true }: { item: Run; lazy?: boolean } = $props()
  let previous = $derived(
    'runs' in item ? (item as Item).runs.find((r) => r.cover !== undefined) : undefined,
  )
  let url = $derived(still(item) ?? (previous && still(previous)))
  let Icon = $derived(icons[item.category])
</script>

{#if url}
  <img loading={lazy ? 'lazy' : 'eager'} class="photo" src={url} alt={title(item)} />
{:else}
  <div class={'empty-photo empty-' + item.category} role="img" aria-label={title(item)}>
    <Icon size={40} strokeWidth={1.25} /><span>{item.brand}</span>
  </div>
{/if}
