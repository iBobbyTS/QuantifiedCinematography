<script lang="ts">
  import { onDestroy } from 'svelte'
  import Link2 from '@lucide/svelte/icons/link-horizontal'
  import Check from '@lucide/svelte/icons/check'
  let { href, label }: { href: string; label: string } = $props()
  let copied = $state(''),
    failed = $state('')
  let timeout: ReturnType<typeof setTimeout>
  onDestroy(() => clearTimeout(timeout))
  async function share() {
    const link = new URL(href, location.href).href
    try {
      await navigator.clipboard.writeText(link)
      failed = ''
      copied = link
      clearTimeout(timeout)
      timeout = setTimeout(() => (copied = ''), 2000)
    } catch {
      copied = ''
      failed = link
    }
  }
  let target = $derived(new URL(href, location.href).href)
</script>

<button class="icon border" type="button" aria-label={label} title={label} onclick={share}>
  {#if copied === target}<Check />{:else}<Link2 />{/if}
</button>
{#if copied === target}<small role="status">已复制</small>{/if}
{#if failed === target}
  <input readonly value={target} onfocus={(e) => e.currentTarget.select()} aria-label="复制此链接" />
{/if}

<style>
  input {
    flex-basis: 100%;
    min-width: 0;
    max-width: 100%;
  }
</style>
