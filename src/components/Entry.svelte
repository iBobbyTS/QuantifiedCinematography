<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import Plus from '@lucide/svelte/icons/plus'
  import Save from '@lucide/svelte/icons/save'
  import Download from '@lucide/svelte/icons/download'
  import Check from '@lucide/svelte/icons/check'
  import { categories, type Category, type Item, type Video } from '../schema'
  import { metrics, formatValue } from '../metrics'
  import { title, validate, combine, catalog, condition, regionMetric, regionUnit } from '../library'
  import { download } from './shared'
  import { blank, measurement, extractVideo, sourceSecond, type Line } from './entryHelpers'
  import Source from './Source.svelte'
  import Collaboration from './Collaboration.svelte'
  import Backup from './Backup.svelte'
  import EntryLine from './EntryLine.svelte'
  let {
    items,
    videos,
    save,
    enabled,
    restore,
  }: {
    restore: (records: Video[]) => void
    items: Item[]
    videos: Video[]
    save: (v: Video, token: string) => Promise<void>
    enabled: boolean
  } = $props()
  let category = $state<Category>('camera')
  let device = $state(''),
    bvid = $state('')
  let lines = $state.raw<Line[]>([blank('camera')])
  let result = $state.raw<Video | null>(null)
  let error = $state(''),
    busy = $state(false),
    success = $state(''),
    token = $state(''),
    shared = $state(false)
  let current = $derived(items.find((r) => r.id === device))
  let src = $derived(videos.find((v) => v.bvid === bvid))
  let batch = $derived(
    Math.max(0, ...(src?.devices.filter((d) => d.id === device).map((d) => d.batch) ?? [])) + 1,
  )
  function reset() {
    result = null
    success = ''
    error = ''
  }
  function replace(newLines: Line[]) {
    reset()
    lines = newLines
  }
  function setBv(input: HTMLInputElement) {
    const parsed = extractVideo(input.value)
    bvid = parsed.bvid
    input.value = bvid
    if (parsed.at !== undefined && !lines[0].at)
      lines = [{ ...lines[0], at: parsed.at }, ...lines.slice(1)]
  }
  function parse(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
    e.preventDefault()
    reset()
    const fields = new FormData(e.currentTarget)
    const text = (k: string) => String(fields.get(k) ?? '').trim()
    try {
      const duration = src?.duration ?? Number(text('duration'))
      const start = src?.collaboration?.start ?? 0
      const end = src?.collaboration?.end ?? duration
      const checkAt = (at: number, label: string) => {
        if (at < start || at >= end)
          throw Error(
            label +
              '超出' +
              (src?.collaboration ? '家硕的测试片段' : '原片范围') +
              '，可填 ' +
              start +
              ' 至 ' +
              (Math.ceil(end) - 1) +
              ' 秒。',
          )
        return at
      }
      const input = validate({
        bvid,
        title: src?.title ?? text('title'),
        date: src?.date ?? text('published'),
        duration,
        category: src?.category ?? category,
        collaboration: src?.collaboration,
        devices: [
          {
            id: current?.id ?? text('id'),
            brand: current?.brand ?? text('brand'),
            model: current?.model ?? text('model'),
            type: current?.type ?? text('type'),
            category,
            batchName: text('name') || undefined,
            measuredOn: text('date') || undefined,
            batch,
            summary: text('summary') || undefined,
            summaryAt: text('summary')
              ? [checkAt(sourceSecond(text('summaryAt') || lines[0].at, bvid), '作者说明位置')]
              : undefined,
            measurements: lines.map((line, index) => {
              try {
                const data = measurement(line, bvid)
                checkAt(data.at, '读数位置')
                if (data.noteAt !== undefined) checkAt(data.noteAt, '说明位置')
                return data
              } catch (error) {
                throw Error(
                  '读数 ' + (index + 1) + ' · ' + (error instanceof Error ? error.message : '格式无效'),
                )
              }
            }),
          },
        ],
      })
      if (!current && items.some((d) => d.id === input.devices[0].id))
        throw Error('此 ID 已存在，请在型号列表中选择后再添加。')
      catalog(combine([...videos, input]))
      result = input
    } catch (e) {
      error = e instanceof Error ? e.message : '无法校验数据'
    }
  }
  async function commit() {
    if (!result || busy) return
    const record = result
    busy = true
    error = ''
    try {
      await save(record, shared ? token : '')
      success = record.devices[0].id
      device = success
      token = ''
      result = null
      lines = [blank(category)]
    } catch (e) {
      error = e instanceof Error ? e.message : '未能保存'
    } finally {
      busy = false
    }
  }
  function chooseCategory(value: Category) {
    category = value
    device = ''
    replace([blank(value)])
  }
</script>

<div class="entry">
  <div class="crumbs"><a href="#/"><ArrowLeft size={16} />器材库</a></div>
  <h1>录入测试</h1>
  <p class="subtitle">
    每次保存新增一个批次，保留此前的实测。相同型号、工况名与条件下，逐项采用最新读数。请只录入家硕 B
    站原片、对应简介或作者置顶评论中可核对的结果。作者有勘误字幕时，以勘误字幕为准。
  </p>
  <Backup
    {videos}
    restore={(v) => {
      restore(v)
      reset()
    }}
  />
  {#if success}
    <p class="success" role="status">
      <Check size={16} />已保存到{shared ? '共享库' : '本机'}。
      <a href={'#/device/' + success}>查看器材 →</a>
    </p>
  {/if}
  <form onsubmit={parse} oninput={reset} onchange={reset}>
    <section class="panel">
      <h2>器材与批次</h2>
      <div class="form-grid">
        <label>
          类别<select
            value={category}
            onchange={(e) => chooseCategory(e.currentTarget.value as Category)}
          >
            {#each Object.entries(categories) as [v, label]}<option value={v}>{label}</option>{/each}
          </select>
        </label>
        <label>
          器材<select bind:value={device}>
            <option value="">＋ 新器材</option>
            {#each items.filter((d) => d.category === category) as d (d.id)}<option value={d.id}>
                {title(d)}
              </option>{/each}
          </select>
        </label>
        {#if !current}
          <label>品牌<input name="brand" required placeholder="品牌名" /></label>
          <label>型号<input name="model" required placeholder="避免重复品牌名" /></label>
          <label>
            器材 ID<input
              name="id"
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              placeholder="小写英文、数字和短横线"
            />
          </label>
          <label>类型<input name="type" required placeholder="例如 全画幅电影机" /></label>
        {/if}
        <label>
          批次名称（可选）<input name="name" placeholder={'第 ' + batch + ' 组，可注明固件或样本'} />
        </label>
        <label>实测日期（缺省用发布日期）<input type="date" name="date" /></label>
      </div>
    </section>
    <section class="panel">
      <h2>原片</h2>
      {#if src}<Collaboration v={src} />{/if}
      <div class="form-grid">
        <label>
          BV 号<input
            required
            list="bv"
            value={bvid}
            oninput={(e) => setBv(e.currentTarget)}
            pattern={'BV[a-zA-Z0-9]{10}'}
            placeholder="输入 BV 号或粘贴 B 站视频链接"
          />
          <small>粘贴带时间码的 B 站链接，可自动填写第一项空白来源秒数。</small>
        </label>
        <datalist id="bv">
          {#each videos as v}<option value={v.bvid}>{v.title}</option>{/each}
        </datalist>
        {#key src?.bvid}
          <label>标题<input name="title" value={src?.title ?? ''} readonly={!!src} required /></label>
          <label>
            发布日期<input
              type="date"
              name="published"
              value={src?.date ?? ''}
              readonly={!!src}
              required
            />
          </label>
          <label>
            时长（秒）<input
              name="duration"
              type="number"
              step="any"
              min="0.01"
              value={src?.duration ?? ''}
              readonly={!!src}
              required
            />
          </label>
        {/key}
      </div>
    </section>
    <section class="panel">
      <h2>实测读数</h2>
      <p class="muted">
        复测时沿用原工况名和条件。每条读数和说明都可填整秒、分:秒、时:分:秒，或粘贴这期原片的带时间链接。
      </p>
      {#each lines as l, i}
        <EntryLine
          {l}
          index={i}
          {current}
          patch={(p) => replace(lines.map((x, j) => (j === i ? { ...x, ...p } : x)))}
          copy={() =>
            replace([
              ...lines,
              { ...l, raw: '', note: '', noteAt: '', noteOrigin: undefined, rpid: undefined },
            ])}
          remove={lines.length > 1 ? () => replace(lines.filter((_, j) => j !== i)) : undefined}
        />
      {/each}
      <button type="button" class="button" onclick={() => replace([...lines, blank(category)])}>
        <Plus size={16} />增加读数
      </button>
      <label>
        作者说明（可选）<textarea name="summary" placeholder="只填作者发布的说明，保留原意。"></textarea>
      </label>
      <label>
        说明对应秒数（默认首项读数）<input name="summaryAt" placeholder="秒数、时间码或原片链接" />
      </label>
      <button type="submit" class="button primary">检查并预览</button>
    </section>
  </form>
  {#if result}
    {const checked = $derived(result)}
    <section class="panel">
      <h2>核对原片与读数</h2>
      {#if checked.devices[0].summary && checked.devices[0].summaryAt}
        <p>
          作者说明 · {checked.devices[0].summary}
          <Source at={checked.devices[0].summaryAt[0]} source={checked} desc="作者说明" />
        </p>
      {/if}
      {#each checked.devices[0].measurements as t, i}
        <div class="note">
          <Source at={t.at} source={checked} reply={t.kind === 'pinned' ? t.rpid : undefined} />
          <span>
            {t.measuredOn ? t.measuredOn + ' 实测 · ' : ''}{t.label} · {condition(t)} · {t.roi
              ? regionMetric(t) + ' 画面分布测点'
              : metrics[lines[i].metric].name}　
            {t.roi
              ? lines[i].raw
              : formatValue(t.values[lines[i].metric], metrics[lines[i].metric].unit)}
            {t.roi ? regionUnit(t) : metrics[lines[i].metric].unit}
            {t.note ?? ''}
            {#if t.noteAt !== undefined}<Source
                at={t.noteAt}
                source={checked}
                reply={t.noteOrigin === 'pinned' ? t.rpid : undefined}
                desc="作者说明"
              />{/if}
          </span>
        </div>
      {/each}
      {#if enabled}
        <label>
          保存位置<select
            value={shared ? 'shared' : 'local'}
            onchange={(e) => {
              shared = e.currentTarget.value === 'shared'
              token = ''
            }}
          >
            <option value="local">本机浏览器</option><option value="shared">共享库（管理员）</option>
          </select>
        </label>
      {/if}
      {#if shared}
        <label>管理密钥<input bind:value={token} type="password" autocomplete="off" /></label>
      {:else}<p>本机记录仅在此浏览器可见。下载 JSON 可用于备份或并入站点数据。</p>{/if}
      <div class="actions">
        <button class="button primary" disabled={busy || (shared && !token)} onclick={commit}>
          <Save size={16} />保存到{shared ? '共享库' : '本机'}
        </button>
        <button
          class="button"
          onclick={() =>
            download(
              checked.bvid + '-' + checked.devices[0].id + '-' + batch + '.json',
              JSON.stringify(checked, null, 2),
            )}
        >
          <Download size={16} />下载 JSON
        </button>
      </div>
    </section>
  {/if}
  {#if error}<p role="alert" class="error">{error}</p>{/if}
</div>
