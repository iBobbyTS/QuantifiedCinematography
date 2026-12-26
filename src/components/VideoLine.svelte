<script lang="ts">
  import type { Video } from '../schema'
  import { timestamp } from '../library'
  import ExternalLink from '@lucide/svelte/icons/external-link'
  import Source from './Source.svelte'
  import Collaboration from './Collaboration.svelte'
  let { v, at }: { v: Video; at: number } = $props()
</script>

<Source class="video-line" source={v} {at}>
  <span>{v.title}</span><small>{v.date}　{timestamp(at)} <ExternalLink size={14} /></small>
</Source>
<Collaboration {v} />
