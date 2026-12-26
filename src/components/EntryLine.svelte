<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy'
  import Trash2 from '@lucide/svelte/icons/trash'
  import { metrics } from '../metrics'
  import { condition, regionUnit, regionMetric } from '../library'
  import type { Item } from '../schema'
  import { type Line, isMap, mapTypes } from './entryHelpers'
  let {
    l,
    index,
    current,
    minSec,
    maxSec,
    copy,
    remove,
    patch,
  }: {
    l: Line
    index: number
    current?: Item
    minSec: number
    maxSec?: number
    copy: () => void
    remove?: () => void
    patch: (p: Partial<Line>) => void
  } = $props()
  function useHistory(menu: HTMLSelectElement) {
    const t = current?.tests[+menu.value]
    if (!t) return
    patch({
      label: t.label,
      conditions: Object.entries(t.conditions ?? {})
        .map(([k, v]) => k + '=' + v)
        .join('；'),
      metric: t.roi
        ? t.roiMetric === 'MTF50P'
          ? 'roi-50p'
          : t.roiMetric === 'MTF20P'
            ? 'roi-20p'
            : (Object.entries(mapTypes).find(([, unit]) => unit === regionUnit(t))?.[0] ?? 'roi')
        : (Object.keys(t.values)[0] ?? l.metric),
      raw: '',
    })
    menu.value = ''
  }
</script>

<fieldset>
  <legend>读数 {index + 1}</legend>
  <div class="form-grid">
    {#if current}
      <label class="full">
        沿用历史工况
        <select value="" onchange={(e) => useHistory(e.currentTarget)}>
          <option value="" disabled>选择历史工况</option>
          {#each current.tests as t, j}<option value={j}>
              {t.label}
              {condition(t)}{t.roi ? ' · ' + regionMetric(t) : ''}
            </option>{/each}
        </select>
      </label>
    {/if}
    <label>
      工况名<input
        value={l.label}
        oninput={(e) => patch({ label: e.currentTarget.value })}
        placeholder="例如 4K H.265"
        required
      />
    </label>
    <label>
      条件（可选）<input
        value={l.conditions}
        oninput={(e) => patch({ conditions: e.currentTarget.value })}
        placeholder="ISO=800；帧率=25p"
      />
    </label>
    <label>
      指标
      <select value={l.metric} onchange={(e) => patch({ metric: e.currentTarget.value, raw: '' })}>
        <option value="roi">MTF50 · 画面分布测点（LW/PH）</option>
        <option value="roi-50p">MTF50P · 画面分布测点（LW/PH）</option>
        <option value="roi-20p">MTF20P · 画面分布测点（LW/PH）</option>
        <option value="roi-ca">色差 · 画面分布测点（%Ctr-Cor）</option>
        <option value="roi-unscaled">分辨率 · 画面分布测点（图示值）</option>
        {#each Object.entries(metrics) as [k, m]}<option value={k}>{m.group} · {m.name}</option>{/each}
      </select>
    </label>
    {#if isMap(l.metric)}
      <label class="full">
        画面分布测点 · {mapTypes[l.metric]}
        <textarea
          value={l.raw}
          required
          oninput={(e) => patch({ raw: e.currentTarget.value })}
          placeholder={l.metric === 'roi-ca' ? '1=0.0202 2=0.0152' : '29=1420 30=1566'}></textarea>
        <small>
          按 3 行 5 列逐行填写，每格依次为上、左、右、下。整图用空格分隔 60 个值，缺测写
          -。也可以只填部分点，序号从 1 开始，例如 {l.metric === 'roi-ca'
            ? '1=0.0202 为左上格上方，填图上的原始百分数。'
            : '29=1420 为中心格上方。'}
        </small>
      </label>
    {:else}
      <label>
        实测值 {metrics[l.metric].unit}
        <input
          type="number"
          step="any"
          value={l.raw}
          required
          oninput={(e) => patch({ raw: e.currentTarget.value })}
        />
      </label>
    {/if}
    <label>
      本项实测日（可选）
      <input
        type="date"
        value={l.measuredOn}
        oninput={(e) => patch({ measuredOn: e.currentTarget.value })}
      />
      <small>引用其他日期的测试图时单独填写。留空沿用本批次日期。</small>
    </label>
    <label>
      作者对该读数的说明（可选）
      <input
        value={l.note}
        oninput={(e) => patch({ note: e.currentTarget.value })}
        placeholder="仅录入作者发布的解释"
      />
    </label>
    {#if l.note.trim()}
      <label>
        说明位置
        <select
          value={l.noteOrigin ?? 'video'}
          onchange={(e) => patch({ noteOrigin: e.currentTarget.value as Line['noteOrigin'] })}
        >
          <option value="video">原片</option>
          <option value="description">原片简介</option>
          <option value="pinned">作者置顶评论</option>
        </select>
      </label>
      <label>
        备注对应秒数（可选）
        <input
          type="number"
          min={minSec}
          step="1"
          max={maxSec}
          value={l.noteAt}
          oninput={(e) => patch({ noteAt: e.currentTarget.value })}
          placeholder="与读数出处不同时填写"
        />
      </label>
    {/if}
    <label>
      来源秒数<input
        type="number"
        step="1"
        min={minSec}
        max={maxSec}
        value={l.at}
        oninput={(e) => patch({ at: e.currentTarget.value })}
        required
      />
    </label>
    <label>
      依据
      <select value={l.kind} onchange={(e) => patch({ kind: e.currentTarget.value as Line['kind'] })}>
        <option value="chart">原片图表</option>
        <option value="subtitle">画面字幕</option>
        <option value="voice">人工复听口播</option>
        <option value="description">原片简介</option>
        <option value="pinned">作者置顶评论</option>
      </select>
    </label>
    {#if l.kind === 'pinned' || (l.note.trim() && l.noteOrigin === 'pinned')}
      <label>
        作者置顶评论 ID<input
          required
          inputmode="numeric"
          value={l.rpid ?? ''}
          pattern="[1-9][0-9]*"
          oninput={(e) => patch({ rpid: e.currentTarget.value })}
        />
      </label>
    {/if}
  </div>
  <div class="actions">
    <button type="button" class="link" onclick={copy}><Copy size={14} />复制工况</button>
    {#if remove}<button type="button" class="link" onclick={remove}>
        <Trash2 size={14} />删除
      </button>{/if}
  </div>
</fieldset>
