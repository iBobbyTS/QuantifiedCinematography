<script lang="ts">
  import Columns2 from '@lucide/svelte/icons/columns-2'
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import X from '@lucide/svelte/icons/x'
  import { title } from '../library'
  import type { Item } from '../schema'
  import type { Selection } from './shared'
  import Photo from './Photo.svelte'
  let { items, selection, clear }: { items: Item[]; selection: Selection; clear: () => void } = $props()
</script>

{#if items.length}
  <aside class="tray" aria-label="待对比器材">
    <strong><Columns2 size={17} />对比 <small>{items.length}/4</small></strong>
    <div>
      {#each items as d (d.id)}
        <button aria-label={'移出对比 ' + title(d)} onclick={() => selection.toggle(d.id)}>
          <Photo item={d} /><span>{d.model}</span><X size={13} />
        </button>
      {/each}
    </div>
    <button class="link" onclick={clear}>清空</button>
    <a class="button primary" href="#/compare">
      {items.length < 2 ? '添加器材' : '开始对比'}<ArrowUpRight size={16} />
    </a>
  </aside>
{/if}
