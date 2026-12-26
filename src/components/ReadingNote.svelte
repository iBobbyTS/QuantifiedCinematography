<script lang="ts">
  import type { Test } from '../schema'
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import { timestamp } from '../library'
  import Source from './Source.svelte'
  let { test }: { test: Test } = $props()
</script>

{#if test.note || test.reprint || test.original}
  <small class="attention">
    {test.reprint ? '历史汇总 · ' : ''}{test.note ?? '原片引用'}
    {#if test.original && test.originalSource}
      <Source source={test.originalSource} at={test.original.at} desc="同图首发片段">
        原图 {timestamp(test.original.at)}
        <ArrowUpRight size={12} />
      </Source>
    {/if}
    {#if test.noteAt !== undefined}
      <Source source={test.source} at={test.noteAt} desc="读数备注" />
    {/if}
  </small>
{/if}
