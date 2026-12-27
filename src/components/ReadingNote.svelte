<script lang="ts">
  import { originLabels, type Test } from '../schema'
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import { timestamp } from '../library'
  import Source from './Source.svelte'
  let { test }: { test: Test } = $props()
  let sameSource = $derived(
    (test.kind === 'description' || test.kind === 'pinned') &&
      test.kind === test.noteOrigin &&
      (test.noteAt ?? test.at) === test.at,
  )
</script>

{#if test.note || test.reprint || test.original || test.kind === 'description' || test.kind === 'pinned'}
  <small class="author-note">
    {#if test.reprint}历史汇总
    {/if}
    {#if test.kind === 'pinned' || test.kind === 'description'}
      <Source source={test.source} at={test.at} reply={test.kind === 'pinned' ? test.rpid : undefined}>
        {originLabels[test.kind]}
        {timestamp(test.at)} ↗
      </Source>
    {/if}
    {#if test.note}{sameSource ? '' : originLabels[test.noteOrigin ?? 'video']} · {test.note}{/if}
    {#if test.original && test.originalSource}
      <Source source={test.originalSource} at={test.original.at} desc="同图首发片段">
        原图 {timestamp(test.original.at)}
        <ArrowUpRight size={12} />
      </Source>
    {/if}
    {#if test.note && !sameSource}
      <Source
        source={test.source}
        at={test.noteAt ?? test.at}
        reply={test.noteOrigin === 'pinned' ? test.rpid : undefined}
        desc={originLabels[test.noteOrigin ?? 'video']}
      />
    {/if}
  </small>
{/if}
