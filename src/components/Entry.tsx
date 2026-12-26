import { parseRegion } from '../regions'
import { useState, useRef, type FormEvent } from 'react'
import { ArrowLeft, Plus, Save, Trash2, Download, Copy, Check } from 'lucide-react'
import { categories, type Category, type Item, type Video } from '../schema'
import { metrics } from '../metrics'
import { title, validate, combine, catalog, condition, regionUnit } from '../library'
import { Collaboration, Source, download } from './shared'

type Line = {
  label: string
  conditions: string
  metric: string
  raw: string
  measuredOn?: string
  note?: string
  noteAt?: string
  at: string
  kind: 'chart' | 'subtitle' | 'voice'
}
const isMap = (metric: string) => metric === 'roi' || metric === 'roi-unscaled'
const blank: Line = { label: '', conditions: '', metric: 'snr2', raw: '', at: '', kind: 'chart' }
const starter = { camera: 'snr2', phone: 'snr2', light: 'bare', lens: 'mtf50' }
export function Entry({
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
}) {
  const [backup, queue] = useState<Video[]>([])
  const [report, notify] = useState('')
  const file = useRef<HTMLInputElement>(null)
  async function checkBackup(input?: File) {
    queue([])
    notify('')
    if (!input) return
    try {
      if (input.size > 4 * 1024 * 1024) throw Error('文件过大，请分为小于 4 MB 的备份。')
      const raw = JSON.parse(await input.text())
      const records = (Array.isArray(raw) ? raw : [raw]).map(validate)
      if (
        !records.length ||
        records.some((v) => !v.devices.length || v.devices.some((d) => d.cover !== undefined))
      )
        throw Error('请使用本机备份或不带封面的读数 JSON。')
      catalog(combine([...videos, ...records]))
      queue(records)
    } catch {
      notify('未能导入。请检查 JSON 格式、指标和是否存在重复批次。')
    }
  }
  function importBackup() {
    try {
      restore(backup)
      notify('已将 ' + backup.length + ' 条记录保存到本机。')
      queue([])
      if (file.current) file.current.value = ''
      preview(null)
    } catch {
      notify('未写入，请检查是否重复及本机存储空间。')
    }
  }
  const [category, cat] = useState<Category>('camera')
  const [device, choose] = useState('')
  const [bvid, bv] = useState('')
  const [lines, update] = useState<Line[]>([blank])
  const [result, preview] = useState<Video | null>(null)
  const [error, fail] = useState('')
  const [busy, pending] = useState(false)
  const [success, saved] = useState('')
  const [token, key] = useState('')
  const [shared, publish] = useState(false)
  const current = items.find((r) => r.id === device)
  const src = videos.find((v) => v.bvid === bvid)
  const minSec = src?.collaboration?.start ?? 0
  const maxSec = src ? Math.ceil(src.collaboration?.end ?? src.duration) - 1 : undefined
  const batch =
    Math.max(0, ...(src?.devices.filter((d) => d.id === device).map((d) => d.batch) ?? [])) + 1
  function patch(i: number, p: Partial<Line>) {
    update(lines.map((x, j) => (j === i ? { ...x, ...p } : x)))
  }
  function parse(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    fail('')
    saved('')
    const fields = new FormData(e.currentTarget)
    const text = (k: string) => String(fields.get(k) ?? '').trim()
    try {
      const measures = lines.map((l) => {
        const pairs = l.conditions
          .split(/[;；]/)
          .filter((s) => s.trim())
          .map((a) => {
            const p = a.indexOf('=')
            if (p <= 0 || !a.slice(p + 1).trim()) throw Error('测试条件需按 ISO=800；帧率=25p 填写。')
            return [a.slice(0, p).trim(), a.slice(p + 1).trim()]
          })
        const conditions = Object.fromEntries(pairs)
        if (Object.keys(conditions).length !== pairs.length)
          throw Error('同一读数不能重复填写相同条件名。')
        if (!l.raw.trim() || !l.at.trim()) throw Error('各项须填写读数和来源秒数。')
        return {
          at: Number(l.at),
          measuredOn: l.measuredOn || undefined,
          label: l.label.trim(),
          values: isMap(l.metric) ? {} : { [l.metric]: Number(l.raw) },
          roiUnit: l.metric === 'roi-unscaled' ? '图示值' : undefined,
          roi: isMap(l.metric) ? parseRegion(l.raw) : undefined,
          note: l.note?.trim() || undefined,
          noteAt: l.note?.trim() && l.noteAt?.trim() ? Number(l.noteAt) : undefined,
          conditions,
          kind: l.kind,
        }
      })
      const input = validate({
        bvid,
        title: src?.title ?? text('title'),
        date: src?.date ?? text('published'),
        duration: src?.duration ?? Number(text('duration')),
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
            summary: text('summary'),
            measurements: measures,
          },
        ],
      })
      if (!current && items.some((d) => d.id === input.devices[0].id))
        throw Error('此 ID 已存在，请在型号列表中选择后再添加。')
      catalog(combine([...videos, input]))
      preview(input)
    } catch (e) {
      fail(e instanceof Error ? e.message : '无法校验数据')
    }
  }
  async function commit() {
    if (!result || busy) return
    pending(true)
    fail('')
    try {
      await save(result, shared ? token : '')
      saved(result.devices[0].id)
      key('')
      preview(null)
      update([{ ...blank, metric: starter[category] }])
    } catch (e) {
      fail(e instanceof Error ? e.message : '未能保存')
    } finally {
      pending(false)
    }
  }
  return (
    <div className="entry">
      <div className="crumbs">
        <a href="#/">
          <ArrowLeft size={16} />
          器材库
        </a>
      </div>
      <h1>录入测试</h1>
      <p className="subtitle">
        每次保存新增一个批次，保留此前的实测。相同型号、工况名与条件下，逐项采用最新读数。请只录入家硕 B
        站原片中可核对的结果。
      </p>
      <details className="backup">
        <summary>从 JSON 恢复本机记录</summary>
        <p>
          支持单个批次文件和「数据说明」导出的本机备份。校验成功后一次性追加，重复或无效的备份会整份拒绝。
        </p>
        <input
          aria-label="选择备份"
          type="file"
          ref={file}
          accept=".json,application/json"
          onChange={(e) => checkBackup(e.target.files?.[0])}
        />
        {backup.length > 0 && (
          <>
            <ul>
              {backup.map((v, i) => (
                <li key={i}>
                  <Source source={v} at={v.devices[0].measurements[0].at} /> {v.title} ·{' '}
                  {v.devices.length} 组
                </li>
              ))}
            </ul>
            <button className="button" onClick={importBackup}>
              导入 {backup.length} 条记录
            </button>
          </>
        )}
        {report && <p role="status">{report}</p>}
      </details>
      {success && (
        <p className="success" role="status">
          <Check size={16} />
          已保存到{shared ? '共享库' : '本机'}。 <a href={'#/device/' + success}>查看器材 →</a>
        </p>
      )}
      <form
        onSubmit={parse}
        onChange={() => {
          preview(null)
          saved('')
        }}
      >
        <section className="panel">
          <h2>器材与批次</h2>
          <div className="form-grid">
            <label>
              类别
              <select
                value={category}
                onChange={(e) => {
                  const c = e.target.value as Category
                  cat(c)
                  choose('')
                  update([{ ...blank, metric: starter[c] }])
                }}
              >
                {Object.entries(categories).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              器材
              <select value={device} onChange={(e) => choose(e.target.value)}>
                <option value="">＋ 新器材</option>
                {items
                  .filter((d) => d.category === category)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {title(d)}
                    </option>
                  ))}
              </select>
            </label>
            {!current && (
              <>
                <label>
                  品牌
                  <input name="brand" required placeholder="品牌名" />
                </label>
                <label>
                  型号
                  <input name="model" required placeholder="避免重复品牌名" />
                </label>
                <label>
                  器材 ID
                  <input
                    name="id"
                    required
                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                    placeholder="小写英文、数字和短横线"
                  />
                </label>
                <label>
                  类型
                  <input name="type" required placeholder="例如：全画幅电影机" />
                </label>
              </>
            )}
            <label>
              批次名称（可选）
              <input name="name" placeholder={'第 ' + batch + ' 组，可注明固件或样本'} />
            </label>
            <label>
              实测日期（缺省用发布日期）
              <input type="date" name="date" />
            </label>
          </div>
        </section>
        <section className="panel">
          <h2>原片</h2>
          {src && <Collaboration v={src} />}
          <div className="form-grid">
            <label>
              BV 号
              <input
                required
                list="bv"
                value={bvid}
                onChange={(e) => bv(e.target.value.trim())}
                pattern="BV[a-zA-Z0-9]{10}"
                placeholder="输入或选择 BV 号"
              />
            </label>
            <datalist id="bv">
              {videos.map((v) => (
                <option key={v.bvid} value={v.bvid}>
                  {v.title}
                </option>
              ))}
            </datalist>
            <label>
              标题
              <input
                key={'title' + src?.bvid}
                name="title"
                defaultValue={src?.title}
                readOnly={!!src}
                required
              />
            </label>
            <label>
              发布日期
              <input
                key={'published' + src?.bvid}
                type="date"
                name="published"
                defaultValue={src?.date}
                readOnly={!!src}
                required
              />
            </label>
            <label>
              时长（秒）
              <input
                key={'duration' + src?.bvid}
                name="duration"
                type="number"
                step="any"
                min="0.01"
                defaultValue={src?.duration}
                readOnly={!!src}
                required
              />
            </label>
          </div>
        </section>
        <section className="panel">
          <h2>实测读数</h2>
          <p className="muted">
            同一工况复测时沿用原工况名和条件。每一项都须填写能看到或听到该读数的秒数。
          </p>
          {lines.map((l, i) => (
            <fieldset key={i}>
              <legend>读数 {i + 1}</legend>
              <div className="form-grid">
                {current && (
                  <label className="full">
                    沿用历史工况
                    <select
                      value=""
                      onChange={(e) => {
                        const t = current.tests[+e.target.value]
                        if (t)
                          patch(i, {
                            label: t.label,
                            conditions: Object.entries(t.conditions ?? {})
                              .map(([k, v]) => k + '=' + v)
                              .join('；'),
                            metric:
                              Object.keys(t.values)[0] ??
                              (t.roi ? (regionUnit(t) === '图示值' ? 'roi-unscaled' : 'roi') : l.metric),
                            raw: '',
                          })
                      }}
                    >
                      <option value="" disabled>
                        选择历史工况
                      </option>
                      {current.tests.map((t, j) => (
                        <option key={j} value={j}>
                          {t.label} {condition(t)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  工况名
                  <input
                    value={l.label}
                    onChange={(e) => patch(i, { label: e.target.value })}
                    placeholder="例如：4K H.265"
                    required
                  />
                </label>
                <label>
                  条件（可选）
                  <input
                    value={l.conditions}
                    onChange={(e) => patch(i, { conditions: e.target.value })}
                    placeholder="ISO=800；帧率=25p"
                  />
                </label>
                <label>
                  指标
                  <select
                    value={l.metric}
                    onChange={(e) => patch(i, { metric: e.target.value, raw: '' })}
                  >
                    <option value="roi">分辨率 · 画面分布测点（LW/PH）</option>
                    <option value="roi-unscaled">分辨率 · 画面分布测点（图示值）</option>
                    {Object.entries(metrics).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.group} · {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                {isMap(l.metric) ? (
                  <label className="full">
                    画面分布测点 · {l.metric === 'roi-unscaled' ? '图示值' : 'LW/PH'}
                    <textarea
                      value={l.raw}
                      required
                      onChange={(e) => patch(i, { raw: e.target.value })}
                      placeholder="29=1420 30=1566"
                    />
                    <small>
                      按 3 行 5 列逐行填写，每格依次为上、左、右、下。整图用空格分隔 60 个值，缺测写
                      -。也可以只填部分点，序号从 1 开始，例如 29=1420 为中心格上方。
                    </small>
                  </label>
                ) : (
                  <label>
                    实测值 {metrics[l.metric].unit}
                    <input
                      type="number"
                      step="any"
                      value={l.raw}
                      required
                      onChange={(e) => patch(i, { raw: e.target.value })}
                    />
                  </label>
                )}
                <label>
                  本项实测日（可选）
                  <input
                    type="date"
                    value={l.measuredOn ?? ''}
                    onChange={(e) => patch(i, { measuredOn: e.target.value })}
                  />
                  <small>引用其他日期的测试图时单独填写。留空沿用本批次日期。</small>
                </label>
                <label>
                  读数备注（可选）
                  <input
                    value={l.note ?? ''}
                    onChange={(e) => patch(i, { note: e.target.value })}
                    placeholder="注明读数限制或图表差异"
                  />
                </label>
                {l.note?.trim() && (
                  <label>
                    备注对应秒数（可选）
                    <input
                      type="number"
                      min={minSec}
                      step="1"
                      max={maxSec}
                      value={l.noteAt ?? ''}
                      onChange={(e) => patch(i, { noteAt: e.target.value })}
                      placeholder="与读数出处不同时填写"
                    />
                  </label>
                )}
                <label>
                  来源秒数
                  <input
                    type="number"
                    step="1"
                    min={minSec}
                    max={maxSec}
                    value={l.at}
                    onChange={(e) => patch(i, { at: e.target.value })}
                    required
                  />
                </label>
                <label>
                  依据
                  <select
                    value={l.kind}
                    onChange={(e) => patch(i, { kind: e.target.value as Line['kind'] })}
                  >
                    <option value="chart">原片图表</option>
                    <option value="subtitle">画面字幕</option>
                    <option value="voice">人工复听口播</option>
                  </select>
                </label>
              </div>
              <div className="actions">
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    preview(null)
                    update([...lines, { ...l, raw: '', note: '', noteAt: '' }])
                  }}
                >
                  <Copy size={14} />
                  复制工况
                </button>
                {lines.length > 1 && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      preview(null)
                      update(lines.filter((_, j) => j !== i))
                    }}
                  >
                    <Trash2 size={14} />
                    删除
                  </button>
                )}
              </div>
            </fieldset>
          ))}
          <button
            type="button"
            className="button"
            onClick={() => {
              preview(null)
              update([...lines, { ...blank, metric: starter[category] }])
            }}
          >
            <Plus size={16} />
            增加读数
          </button>
          <label>
            本批次摘要
            <textarea required name="summary" placeholder="简述测试结果和必要的限制" />
          </label>
          <button type="submit" className="button primary">
            检查并预览
          </button>
        </section>
      </form>
      {result && (
        <section className="panel">
          <h2>核对原片与读数</h2>
          {result.devices[0].measurements.map((t, i) => (
            <div className="note" key={i}>
              <Source at={t.at} source={result} />
              <span>
                {t.measuredOn && t.measuredOn + ' 实测 · '}
                {t.label} · {condition(t)} · {t.roi ? '画面分布测点' : metrics[lines[i].metric].name}　
                {lines[i].raw} {t.roi ? regionUnit(t) : metrics[lines[i].metric].unit} {t.note}{' '}
                {t.noteAt !== undefined && <Source at={t.noteAt} source={result} desc="读数备注" />}
              </span>
            </div>
          ))}
          {enabled && (
            <label>
              保存位置
              <select
                value={shared ? 'shared' : 'local'}
                onChange={(e) => publish(e.target.value === 'shared')}
              >
                <option value="local">本机浏览器</option>
                <option value="shared">共享库（管理员）</option>
              </select>
            </label>
          )}
          {shared ? (
            <label>
              管理密钥
              <input
                value={token}
                type="password"
                onChange={(e) => key(e.target.value)}
                autoComplete="off"
              />
            </label>
          ) : (
            <p>本机记录仅在此浏览器可见。下载 JSON 可用于备份或并入站点数据。</p>
          )}
          <div className="actions">
            <button className="button primary" disabled={busy || (shared && !token)} onClick={commit}>
              <Save size={16} />
              保存到{shared ? '共享库' : '本机'}
            </button>
            <button
              className="button"
              onClick={() =>
                download(
                  result.bvid + '-' + result.devices[0].id + '-' + batch + '.json',
                  JSON.stringify(result, null, 2),
                )
              }
            >
              <Download size={16} />
              下载 JSON
            </button>
          </div>
        </section>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  )
}
