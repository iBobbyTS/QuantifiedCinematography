<script lang="ts">
  import Search from '@lucide/svelte/icons/search'
  let { reset, caption = '没有找到匹配的器材' }: { reset: () => void; caption?: string } = $props()
</script>

<div class="empty">
  <Search size={26} />
  <h3>{caption}</h3>
  <button class="button" onclick={reset}>清除筛选</button>
</div>
