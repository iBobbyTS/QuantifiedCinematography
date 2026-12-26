<script lang="ts">
  import type { Item } from '../schema'
  import { title, runLabel } from '../library'
  let { item, value, onChange }: { item: Item; value: string; onChange: (key: string) => void } =
    $props()
</script>

<select aria-label={title(item) + ' 测试批次'} {value} onchange={(e) => onChange(e.currentTarget.value)}>
  <option value="">逐项最新</option>
  {#each item.runs as r, i (r.key)}
    <option value={r.key}>{runLabel(r)} · #{item.runs.length - i}</option>
  {/each}
</select>
