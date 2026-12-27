<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right'
  import Play from '@lucide/svelte/icons/play'
  import { title, highlights, still, pinAt } from '../library'
  import type { Pack } from '../data'
  import type { Item } from '../schema'
  import MetaValue from './MetaValue.svelte'
  import Source from './Source.svelte'
  let { items, featured }: { items: Item[]; featured: Pack['featured'] } = $props()
  let index = $state(0)
  let slide = $derived(featured[index])
  let item = $derived(items.find((d) => d.id === slide.id)!)
  let run = $derived(item.runs.find((r) => r.source.bvid === slide.bvid)!)
  let unavailable = $state.raw(new Set<string>())
  function move(step: number) {
    index = (index + step + featured.length) % featured.length
  }
  let image = $derived(
    unavailable.has(slide.bvid) ? still(run) : './stills/hero-' + slide.bvid + '.webp',
  )
</script>

<section class={'hero hero-' + item.category} aria-label="精选实测" aria-roledescription="轮播">
  {#key slide.bvid}
    {#if image}<img
        class="hero-photo"
        fetchpriority="high"
        alt=""
        src={image}
        onerror={() => {
          unavailable = new Set(unavailable).add(slide.bvid)
        }}
      />{/if}
    <div class="hero-copy" aria-live="polite">
      <div class="eyebrow"><span class="signal"></span>精选实测 <i></i> {item.type}</div>
      <h1>{title(item)}</h1>
      <div class="hero-numbers">
        {#each highlights(item) as x (x.id)}<MetaValue latest={item.key} {...x} />{/each}
      </div>
      <div class="actions">
        <a class="button primary" href={'#/device/' + item.id}>查看实测 <ArrowRight size={17} /></a>
        <Source
          source={run.source}
          at={run.summaryAt?.[0] ?? run.tests[0].at}
          class="video-cta"
          reply={run.summaryAt?.length ? undefined : pinAt(run.tests, run.tests[0].at)}
        >
          <Play size={13} fill="currentColor" /> 原片 <ArrowUpRight size={14} />
        </Source>
      </div>
    </div>
  {/key}
  {#if featured.length > 1}
    <div class="hero-controls">
      <div class="slide-steps">
        {#each featured as s, j}
          <button
            type="button"
            aria-pressed={index === j}
            aria-label={'精选 ' + title(items.find((d) => d.id === s.id)!)}
            onclick={() => (index = j)}
          >
            <i></i>
          </button>
        {/each}
      </div>
      <button aria-label="上一条精选" class="round" onclick={() => move(-1)}><ChevronLeft /></button>
      <button aria-label="下一条精选" class="round" onclick={() => move(1)}><ChevronRight /></button>
    </div>
  {/if}
</section>
