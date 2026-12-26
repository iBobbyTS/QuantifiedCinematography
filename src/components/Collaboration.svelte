<script lang="ts">
  import type { Video } from '../schema'
  import { timestamp } from '../library'
  import Source from './Source.svelte'
  let { v }: { v: Video } = $props()
  let p = $derived(v.collaboration)
</script>

{#if p}<p class="credit">
    联合投稿 · {p.uploader} 发布　
    <Source source={v} at={p.start}>家硕技术测试 {timestamp(p.start)}–{timestamp(p.end)}</Source>
  </p>{/if}
