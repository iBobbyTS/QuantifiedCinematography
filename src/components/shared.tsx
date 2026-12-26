import { useEffect, useRef, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Layers,
  Camera,
  Aperture,
  Lightbulb,
  Smartphone,
  Play,
  Check,
  Plus,
  X,
  Search,
  ExternalLink,
} from 'lucide-react'
import type { Category, Item, Video, Test, Run } from '../schema'
import { categories } from '../schema'
import {
  timestamp,
  sourceURL,
  highlights,
  title,
  condition,
  still,
  runLabel,
  valueCount,
} from '../library'
import { metrics, formatValue } from '../metrics'

export const icons = { camera: Camera, lens: Aperture, light: Lightbulb, phone: Smartphone }
export type Selection = { selected: string[]; toggle: (id: string) => void }
export function download(name: string, data: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([data], { type: name.endsWith('json') ? 'application/json' : 'text/csv;charset=utf-8' }),
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function Source({
  source,
  at,
  children,
  className = '',
  desc = '',
}: {
  source: Video
  at: number
  children?: ReactNode
  className?: string
  desc?: string
}) {
  const label = timestamp(at)
  return (
    <a
      href={sourceURL(source, at)}
      className={'source ' + className}
      target="_blank"
      rel="noopener noreferrer"
      title={source.title + ' · ' + label + (desc ? ' · ' + desc : '')}
    >
      {children ?? (
        <>
          <Play size={10} fill="currentColor" />
          {label}
        </>
      )}
      <span className="sr-only">
        {' '}
        B 站原片 {label} {desc}（新窗口）
      </span>
    </a>
  )
}
export function ReadingNote({ test }: { test: Test }) {
  if (!test.note && !test.reprint && !test.original) return null
  return (
    <small className="attention">
      {test.reprint && '历史汇总 · '} {test.note ?? '原片引用'}
      {test.original && test.originalSource && (
        <>
          {' '}
          <Source source={test.originalSource} at={test.original.at} desc="同图首发片段">
            原图 {timestamp(test.original.at)} <ArrowUpRight size={12} />
          </Source>
        </>
      )}
      {test.noteAt !== undefined && (
        <>
          {' '}
          <Source source={test.source} at={test.noteAt} desc="读数备注" />
        </>
      )}
    </small>
  )
}
export function valuesLabel(id: string) {
  return id === 'snr2' ? '动态范围 · SNR 2' : id === 'snr1' ? '动态范围 · SNR 1' : metrics[id].short
}
export function MetaValue({ id, test, latest }: { id: string; test: Test; latest?: string }) {
  const what = valuesLabel(id)
  return (
    <Source
      source={test.source}
      at={test.at}
      className="readout"
      desc={test.label + ' ' + condition(test) + ' ' + test.date}
    >
      <span>
        {what}
        <ArrowUpRight size={12} />
      </span>
      <strong>
        {formatValue(test.values[id])}
        <small>{metrics[id].unit}</small>
      </strong>
      {latest && latest !== test.runKey && (
        <time className="earlier" dateTime={test.date}>
          {test.reprint ? '汇总 ' : '取自 '}
          {test.date}
        </time>
      )}
    </Source>
  )
}
export function RunPicker({
  item,
  value,
  onChange,
}: {
  item: Item
  value: string
  onChange: (k: string) => void
}) {
  return (
    <select
      aria-label={title(item) + ' 测试批次'}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">逐项最新</option>
      {item.runs.map((r, i) => (
        <option key={r.key} value={r.key}>
          {runLabel(r)} · #{item.runs.length - i}
        </option>
      ))}
    </select>
  )
}
export function CategoryTabs({
  category,
  setCategory,
}: {
  category: Category | ''
  setCategory: (v: Category | '') => void
}) {
  return (
    <div className="tabs" role="group" aria-label="器材类别">
      <button type="button" aria-pressed={category === ''} onClick={() => setCategory('')}>
        全部
      </button>
      {(Object.keys(categories) as Category[]).map((c) => {
        const Icon = icons[c]
        return (
          <button type="button" key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
            <Icon size={16} />
            {categories[c]}
          </button>
        )
      })}
    </div>
  )
}
export function Photo({ item, lazy = true }: { item: Run; lazy?: boolean }) {
  const previous = 'runs' in item ? (item as Item).runs.find((r) => r.cover !== undefined) : undefined
  const url = still(item) ?? (previous && still(previous)),
    Icon = icons[item.category]
  return url ? (
    <img loading={lazy ? 'lazy' : 'eager'} className="photo" src={url} alt={title(item)} />
  ) : (
    <div className={'empty-photo empty-' + item.category} role="img" aria-label={title(item)}>
      <Icon size={40} strokeWidth={1.25} />
      <span>{item.brand}</span>
    </div>
  )
}
export function CompareButton({
  item,
  selection,
  compact = false,
}: {
  item: Item
  selection: Selection
  compact?: boolean
}) {
  const active = selection.selected.includes(item.id)
  const Icon = active ? Check : Plus
  const action = active ? '移出对比' : '加入对比'
  return (
    <button
      className={compact ? 'add-compare' : 'button'}
      type="button"
      aria-label={action + ' ' + title(item)}
      aria-pressed={active}
      title={action}
      onClick={() => selection.toggle(item.id)}
    >
      <Icon size={compact ? 18 : 16} />
      {!compact && action}
    </button>
  )
}
export function Card({
  item,
  selection,
  index,
  metric,
}: {
  item: Item
  selection: Selection
  index: number
  metric?: string
}) {
  const href = '#/device/' + item.id + (metric ? '?metric=' + encodeURIComponent(metric) : '')
  const Icon = icons[item.category]
  return (
    <article className="card">
      <div className="card-thumb">
        <a href={href} tabIndex={-1}>
          <Photo item={item} lazy={index > 7} />
        </a>
        {item.runs.length > 1 && (
          <span className="history-tag">
            <Layers size={12} />
            {item.runs.length} 组记录
          </span>
        )}
        <CompareButton compact item={item} selection={selection} />
      </div>
      <div className="card-body">
        <div className="card-meta">
          <span>
            <Icon size={14} />
            {item.type}
          </span>
          <time>{item.reprint ? '历史汇总' : item.date.replaceAll('-', '.')}</time>
        </div>
        <h3>
          <a href={href}>{title(item)}</a>
        </h3>
        <div className="metrics">
          {!item.tests.some((t) => Object.keys(t.values).length) && (
            <a href={href}>画面分布 · {valueCount(item)} 个测点</a>
          )}
          {highlights(item).map((x) => (
            <MetaValue key={x.id} latest={item.key} {...x} />
          ))}
        </div>
      </div>
    </article>
  )
}
export function Modal({
  label,
  children,
  close,
  wide = false,
}: {
  label: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'modal wide' : 'modal'}
      aria-label={label}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-body">
        <div className="modal-title">
          <h2>{label}</h2>
          <button type="button" className="icon" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function SearchField({
  value,
  set,
  placeholder = '搜索型号、品牌、指标',
  focus = false,
}: {
  value: string
  set: (s: string) => void
  placeholder?: string
  focus?: boolean
}) {
  return (
    <div className="search-field">
      <Search size={19} />
      <input
        autoFocus={focus}
        aria-label={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <button aria-label="清除搜索" type="button" onClick={() => set('')}>
          <X size={16} />
        </button>
      )}
    </div>
  )
}
export function NoResults({
  reset,
  caption = '没有找到匹配的器材',
}: {
  reset: () => void
  caption?: string
}) {
  return (
    <div className="empty">
      <Search size={26} />
      <h3>{caption}</h3>
      <button className="button" onClick={reset}>
        清除筛选
      </button>
    </div>
  )
}
export function Collaboration({ v }: { v: Video }) {
  const p = v.collaboration
  if (!p) return null
  return (
    <p className="credit">
      联合投稿 · {p.uploader} 发布　
      <Source source={v} at={p.start}>
        家硕技术测试 {timestamp(p.start)}–{timestamp(p.end)}
      </Source>
    </p>
  )
}
export function VideoLine({ v, at }: { v: Video; at: number }) {
  return (
    <>
      <Source className="video-line" source={v} at={at}>
        <span>{v.title}</span>
        <small>
          {v.date}　{timestamp(at)} <ExternalLink size={14} />
        </small>
      </Source>
      <Collaboration v={v} />
    </>
  )
}
