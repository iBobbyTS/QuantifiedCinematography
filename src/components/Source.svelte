<script lang="ts">
  import type { Snippet } from 'svelte'
  import Play from '@lucide/svelte/icons/play'
  import { sourceURL, timestamp } from '../library'
  import type { Video } from '../schema'
  let {
    source,
    at,
    reply,
    children,
    class: style = '',
    desc = '',
  }: {
    source: Video
    at: number
    reply?: string
    children?: Snippet
    class?: string
    desc?: string
  } = $props()
  let label = $derived(timestamp(at))
</script>

<a
  href={sourceURL(source, at, reply)}
  class={'source ' + style}
  target="_blank"
  rel="noopener noreferrer"
  title={source.title + ' · ' + label + (reply ? ' · 作者置顶评论' : '') + (desc ? ' · ' + desc : '')}
>
  {#if children}{@render children()}{:else}<Play size={10} fill="currentColor" />{label}{/if}
  <span class="sr-only"> B 站{reply ? '作者置顶评论 · 相关片段' : '原片'} {label} {desc}（新窗口）</span>
</a>
