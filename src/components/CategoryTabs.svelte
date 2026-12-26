<script lang="ts">
  import { categories, type Category } from '../schema'
  import { icons } from './shared'
  let { category, setCategory }: { category: Category | ''; setCategory: (v: Category | '') => void } =
    $props()
  const kinds = Object.keys(categories) as Category[]
</script>

<div class="tabs" role="group" aria-label="器材类别">
  <button type="button" aria-pressed={category === ''} onclick={() => setCategory('')}>全部</button>
  {#each kinds as c (c)}
    {const Icon = $derived(icons[c])}
    <button type="button" aria-pressed={category === c} onclick={() => setCategory(c)}>
      <Icon size={16} />{categories[c]}
    </button>
  {/each}
</div>
