<script lang="ts">
  import type { Video } from '../schema'
  import { timestamp } from '../library'
  import ExternalLink from '@lucide/svelte/icons/external-link'
  import Source from './Source.svelte'
  import Collaboration from './Collaboration.svelte'
  let { v, at, reply }: { v: Video; at: number; reply?: string } = $props()
</script>

<Source class="video-line" source={v} {at} {reply}>
  <span>{v.title}</span><small>{v.date}　{timestamp(at)} <ExternalLink size={14} /></small>
</Source>
<Collaboration {v} />
