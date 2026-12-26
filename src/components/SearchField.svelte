<script lang="ts">
  import Search from '@lucide/svelte/icons/search'
  import X from '@lucide/svelte/icons/x'
  let {
    value,
    set,
    placeholder = '搜索型号、品牌、指标',
    focus = false,
  }: { value: string; set: (s: string) => void; placeholder?: string; focus?: boolean } = $props()
</script>

<div class="search-field">
  <Search size={19} />
  <input
    data-focus={focus ? 'true' : undefined}
    aria-label={placeholder}
    {value}
    oninput={(e) => set(e.currentTarget.value)}
    {placeholder}
  />
  {#if value}<button aria-label="清除搜索" type="button" onclick={() => set('')}>
      <X size={16} />
    </button>{/if}
</div>
