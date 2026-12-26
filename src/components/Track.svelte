<script lang="ts">
  let { value, low, high }: { value: number; low: number; high: number } = $props()
  let span = $derived(high - low || 1)
</script>

<div class="track" aria-hidden="true">
  <span
    style:left={(100 * (Math.min(value, 0) - low)) / span + '%'}
    style:width={(100 * Math.abs(value)) / span + '%'}
  ></span>
  {#if low < 0}<i style:left={(-100 * low) / span + '%'}></i>{/if}
</div>
