<script lang="ts">
  import Layers from '@lucide/svelte/icons/layers'
  import { title, highlights, valueCount, filterMap, regionId } from '../library'
  import type { Item } from '../schema'
  import { icons, type Selection } from './shared'
  import Photo from './Photo.svelte'
  import CompareButton from './CompareButton.svelte'
  import MetaValue from './MetaValue.svelte'
  let {
    item,
    selection,
    index,
    metric,
  }: { item: Item; selection: Selection; index: number; metric?: string } = $props()
  let target = $derived(metric?.startsWith('map:') ? filterMap(item, metric) : undefined)
  let href = $derived(
    '#/device/' +
      item.id +
      (target
        ? '?map=' + encodeURIComponent(regionId(target))
        : metric
          ? '?metric=' + encodeURIComponent(metric)
          : ''),
  )
  let Icon = $derived(icons[item.category])
  let readings = $derived(highlights(item))
</script>

<article class="card">
  <div class="card-thumb">
    <a {href} tabindex="-1" aria-label={title(item)}><Photo {item} lazy={index > 7} /></a>
    {#if item.runs.length > 1}<span class="history-tag">
        <Layers size={12} />{item.runs.length} 组记录
      </span>{/if}
    <CompareButton compact {item} {selection} />
  </div>
  <div class="card-body">
    <div class="card-meta">
      <span><Icon size={14} />{item.type}</span>
      <time>{item.reprint ? '历史汇总' : item.date.replaceAll('-', '.')}</time>
    </div>
    <h3><a {href}>{title(item)}</a></h3>
    <div class="metrics">
      {#if !item.tests.some((t) => Object.keys(t.values).length)}
        <a {href}>画面分布 · {valueCount(item)} 个测点</a>
      {/if}
      {#each readings as x (x.id)}
        <MetaValue latest={item.key} {...x} />
      {/each}
    </div>
  </div>
</article>
