<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import Bookmark from '@lucide/svelte/icons/bookmark'
  import Search from '@lucide/svelte/icons/search'
  import Moon from '@lucide/svelte/icons/moon'
  import Sun from '@lucide/svelte/icons/sun'
  import ArrowUp from '@lucide/svelte/icons/arrow-up'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import Plus from '@lucide/svelte/icons/plus'
  import Info from '@lucide/svelte/icons/info'
  import Download from '@lucide/svelte/icons/download'
  import X from '@lucide/svelte/icons/x'
  import type { Pack } from './data'
  import type { Video } from './schema'
  import { catalog, combine, title, channel, csv } from './library'
  import { download, type Selection } from './components/shared'
  import { clean, type Query } from './components/query'
  import { read, persist, sharedData, localWith, type Shared } from './storage'
  import { reportView } from './reportView'
  import Modal from './components/Modal.svelte'
  import Card from './components/Card.svelte'
  import Library from './components/Library.svelte'
  import Compare from './components/Compare.svelte'
  import CompareTray from './components/CompareTray.svelte'
  import Picker from './components/Picker.svelte'
  import Report from './components/Report.svelte'
  import Videos from './components/Videos.svelte'

  let { pack }: { pack: Pack } = $props()
  const originals = untrack(() => pack.videos)
  const entry = () => import('./components/Entry.svelte')
  let hash = $state(location.hash)
  let path = $derived(hash.split('?')[0])
  let [page = '', id = '', runKey = ''] = $derived(path.replace(/^#\/?/, '').split('/'))
  let info = $state(false),
    search = $state(false)
  let prefs = $state.raw<Shared>({ entries: [], enabled: false })
  let local = $state.raw(localWith(originals, []))
  let error = $state(''),
    notice = $state('')
  let query = $state.raw<Query>(clean)
  let grid = $state(read('grid', true))
  let light = $state(document.documentElement.dataset.theme === 'light')
  let selection = $state.raw(read<string[]>('compare', []))
  let saved = $state.raw(read<string[]>('favorites', []))
  let videos = $derived(
    prefs.entries.length || local.additions.length
      ? combine([...originals, ...prefs.entries, ...local.additions])
      : originals,
  )
  let items = $derived(catalog(videos))
  let lookup = $derived(new Map(items.map((d) => [d.id, d])))
  let selected = $derived([...new Set(selection.filter((k) => lookup.has(k)))].slice(0, 4))
  let chosen = $derived(selected.map((k) => lookup.get(k)!))
  let item = $derived(lookup.get(id))
  let favorites = $derived(items.filter((d) => saved.includes(d.id)))
  function change(ids: string[]) {
    persist('compare', ids)
    selection = ids
  }
  function toggle(k: string) {
    if (selected.includes(k)) change(selected.filter((x) => x !== k))
    else if (selected.length < 4) change([...selected, k])
    else notice = '最多对比四款器材，请先移除一款。'
  }
  let actions = $derived<Selection>({ selected, toggle })
  function mark() {
    saved = saved.includes(id) ? saved.filter((k) => k !== id) : [...saved, id]
    persist('favorites', saved)
  }
  const labels: Record<string, string> = {
    compare: '数据对比',
    videos: '原片索引',
    saved: '我的收藏',
    entry: '录入测试',
  }
  const nav = [
    ['', '器材库'],
    ['compare', '数据对比'],
    ['videos', '原片索引'],
  ]
  function home() {
    query = clean
    if (!page) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function theme() {
    light = !light
    const mode = light ? 'light' : 'dark'
    document.documentElement.dataset.theme = mode
    try {
      localStorage.setItem('qc-theme', mode)
    } catch {}
  }
  function route() {
    hash = location.hash
    search = false
    info = false
  }
  let view = $derived(
    reportView(hash, (updated) => {
      history.replaceState(history.state, '', updated)
      hash = updated
    }),
  )
  function hotkey(e: KeyboardEvent) {
    if (
      document.querySelector('dialog[open]') ||
      /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
    )
      return
    if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) {
      e.preventDefault()
      search = true
    }
  }
  function loadShared(data: Shared) {
    const refresh = data.entries.length || prefs.entries.length
    prefs = data
    if (refresh) local = localWith(originals, data.entries)
  }
  onMount(() => {
    sharedData(originals)
      .then(loadShared)
      .catch(() => (error = '共享记录暂不可用，当前仅显示内置与本机记录。'))
  })
  $effect(() => {
    if (!notice) return
    const timer = setTimeout(() => (notice = ''), 3800)
    return () => clearTimeout(timer)
  })
  $effect(() => {
    if (path !== undefined) window.scrollTo(0, 0)
  })
  function restore(records: Video[]) {
    catalog(combine([...videos, ...records]))
    if (records.some((v) => !v.devices.length || v.devices.some((d) => d.cover !== undefined)))
      throw Error('仅可导入本机备份和不带封面的新增批次。')
    const next = [...local.additions, ...local.rejected, ...records]
    if (!persist('records', next)) throw Error('未能写入本机，请检查浏览器存储空间。')
    local = localWith(originals, prefs.entries)
  }
  async function addVideo(v: Video, token: string) {
    if (!token) {
      restore([v])
      return
    }
    const r = await fetch('./api/records', {
      method: 'POST',
      body: JSON.stringify(v),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    })
    if (!r.ok) throw Error(r.status === 401 ? '密钥无效' : '未保存，请刷新并检查重复记录。')
    try {
      loadShared(await sharedData(originals))
    } catch {
      loadShared({ entries: [...prefs.entries, v], enabled: true })
      error = '已保存本次记录，其他共享记录请刷新后查看。'
    }
  }
</script>

<svelte:window onhashchange={route} onkeydown={hotkey} />
<svelte:head>
  <title>{item ? title(item) : (labels[page] ?? '影像器材实测库')} · Quantified Cinematography</title>
</svelte:head>
<div class={['app', { 'has-tray': !!selected.length && page !== 'compare' }]}>
  <header class="top">
    <div class="shell">
      <a href="#/" class="logo" onclick={home}>
        <img src="./mark.svg" alt="" /><span>Quantified <b>Cinematography</b></span>
      </a>
      <nav>
        {#each nav as [key, label]}
          <a
            href={'#/' + key}
            onclick={key === '' ? home : undefined}
            aria-current={page === key || (!key && page === 'device') ? 'page' : undefined}
          >
            {label}{#if key === 'compare' && selected.length}<i>{chosen.length}</i>{/if}
          </a>
        {/each}
      </nav>
      <div class="utilities">
        <button class="search-button" aria-label="搜索器材" onclick={() => (search = true)}>
          <Search size={16} /><span>搜索器材</span><kbd>/</kbd>
        </button>
        <a
          class="icon"
          aria-label="我的收藏"
          title="我的收藏"
          href="#/saved"
          aria-current={page === 'saved' ? 'page' : undefined}
        >
          <Bookmark fill={page === 'saved' ? 'currentColor' : 'none'} />
        </a>
        <button
          type="button"
          class="icon"
          title={light ? '深色模式' : '浅色模式'}
          aria-label={light ? '切换深色模式' : '切换浅色模式'}
          onclick={theme}
        >
          {#if light}<Moon />{:else}<Sun />{/if}
        </button>
      </div>
    </div>
  </header>
  <main class="shell">
    {#if error}<div role="alert" class="error">
        {error}<button type="button" aria-label="关闭提示" onclick={() => (error = '')}>
          <X size={16} />
        </button>
      </div>{/if}
    {#if local.rejected.length}
      <button class="error" onclick={() => download('unmerged.json', JSON.stringify(local.rejected))}>
        本机有 {local.rejected.length} 条冲突记录未合并，点击下载备份。
      </button>
    {/if}
    {#if page === ''}
      <Library
        {items}
        featured={pack.featured}
        selection={actions}
        {query}
        update={(q) => (query = { ...query, ...q })}
        {grid}
        setGrid={(b) => {
          persist('grid', b)
          grid = b
        }}
      />
    {:else if page === 'device' && item}
      {#key item.id}
        <Report {item} {runKey} {view} selection={actions} saved={saved.includes(id)} {mark} />
      {/key}
    {:else if page === 'compare'}
      <Compare {chosen} selection={actions} {items} clear={() => change([])} />
    {:else if page === 'videos'}
      <Videos {videos} />
    {:else if page === 'entry'}
      {#await entry()}
        <p>载入录入表单…</p>
      {:then mod}
        <mod.default {items} {videos} enabled={prefs.enabled} save={addVideo} {restore} />
      {:catch}
        <p role="alert">表单加载失败，请刷新后重试。</p>
      {/await}
    {:else if page === 'saved'}
      <div class="page-head">
        <h1>我的收藏</h1>
        <p class="subtitle">收藏保存在当前浏览器中。</p>
      </div>
      <div class="cards">
        {#each favorites as d, i (d.id)}<div><Card item={d} selection={actions} index={i} /></div>{/each}
      </div>
      {#if !favorites.length}
        <div class="empty">
          <Bookmark />
          <h3>还没有收藏</h3>
          <p>在器材详情页点按书签即可收藏。</p>
          <a class="button" href="#/">浏览器材库</a>
        </div>
      {/if}
    {:else}
      <div class="empty">
        <h2>未找到这个页面</h2>
        <a href="#/">返回器材库</a>
      </div>
    {/if}
  </main>
  <footer class="shell">
    <div>
      <a href={channel} target="_blank" rel="noreferrer">B 站 · 家硕_JiashuoMedia</a><span>
        影像器材实测库
      </span>
    </div>
    <div>
      <button type="button" onclick={() => (info = true)}><Info size={15} />数据说明</button>
      <a href="#/entry"><Plus size={16} />录入测试</a>
      <button
        title="导出所有批次"
        onclick={() => download('all-measurements.csv', csv(items.flatMap((d) => d.runs)))}
      >
        <Download size={15} />导出数据
      </button>
      <button aria-label="回到顶部" onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
        <ArrowUp size={17} />
      </button>
    </div>
  </footer>
  {#if page !== 'compare'}<CompareTray
      items={chosen}
      selection={actions}
      clear={() => change([])}
    />{/if}
  {#if search}
    <Picker
      {items}
      label="搜索器材"
      onChoose={(d) => {
        location.hash = '/device/' + d.id
      }}
      close={() => (search = false)}
    />
  {/if}
  {#if info}
    <Modal label="数据说明" close={() => (info = false)}>
      <p>
        本库仅整理家硕_JiashuoMedia
        在哔哩哔哩发布或署名的器材实测。联合投稿仅采用家硕负责的技术测试片段。点击读数或时间码，前往测量当时的画面。视频中疑似误标的内容单独说明。
      </p>
      <h3>版本与条件</h3>
      <p>
        每一项指标和每一个测点独立取最新值。本次缺测时，自动补入同一型号、工况和条件下最近一次有值的记录，保留它的日期与原片位置。以实测日为先，缺省使用原片发布日期。切换测试批次可还原单次数据。
      </p>
      <h3>可比性</h3>
      <p>
        动态范围需核对信噪比阈值、编码和降噪。镜头需核对机身、光圈及标板。灯光需核对距离、色温与附件。未标出的条件并不代表相同。卡片展示代表工况，不作综合评分。仅出现在历史汇总表中的型号排在器材库末尾。
      </p>
      <a class="link" href="#/videos" onclick={() => (info = false)}>
        查看 {videos.filter((v) => v.devices.length).length} 期原片<ChevronRight size={15} />
      </a>
      {#if local.additions.length}
        <button
          class="button"
          onclick={() => download('local-records.json', JSON.stringify(local.additions, null, 2))}
        >
          备份本机记录
        </button>
      {/if}
    </Modal>
  {/if}
  {#if notice}<div role="status" class="notice">{notice}</div>{/if}
</div>
