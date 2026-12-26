import { useState, type CSSProperties } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Rows3,
  SlidersHorizontal,
  ArrowDownWideNarrow,
  ArrowUpRight,
  Play,
  X,
} from 'lucide-react'
import { type Item, type Category, categories } from '../schema'
import { featured } from '../data'
import { metrics } from '../metrics'
import { highlights, title, metricIds, searchItem, byMetric } from '../library'
import { Card, Source, MetaValue, CategoryTabs, Modal, type Selection, NoResults } from './shared'
export type Query = {
  category: Category | ''
  brand: string
  metric: string
  order: 'latest' | 'oldest' | 'name' | 'high' | 'low'
  q: string
}
export const clean: Query = { category: '', brand: '', metric: '', order: 'latest', q: '' }

function Featured({ items }: { items: Item[] }) {
  const [index, change] = useState(0)
  const f = featured[index]
  const item = items.find((d) => d.id === f.id)!
  const featuredRun = item.runs.find((r) => r.source.bvid === f.bvid)!
  function move(shift: number) {
    change((index + shift + featured.length) % featured.length)
  }
  return (
    <section className={'hero hero-' + item.category} aria-label="精选实测" aria-roledescription="轮播">
      <img
        className="hero-photo"
        key={f.id}
        fetchPriority="high"
        alt=""
        src={'./stills/hero-' + f.bvid + '.webp'}
      />
      <div className="hero-copy" aria-live="polite" key={item.id}>
        <div className="eyebrow">
          <span className="signal" />
          精选实测
          <i /> {item.type}
        </div>
        <h1>{title(item)}</h1>
        <div className="hero-numbers">
          {highlights(item).map((x) => (
            <MetaValue key={x.id} latest={item.key} {...x} />
          ))}
        </div>
        <div className="actions">
          <a className="button primary" href={'#/device/' + item.id}>
            查看实测
            <ArrowRight size={17} />
          </a>
          <Source
            source={featuredRun.source}
            at={featuredRun.summaryAt?.[0] ?? featuredRun.tests[0].at}
            className="video-cta"
          >
            <Play size={13} fill="currentColor" />
            原片 <ArrowUpRight size={14} />
          </Source>
        </div>
      </div>
      <div className="hero-controls">
        <div className="slide-steps">
          {featured.map((s, j) => (
            <button
              type="button"
              aria-pressed={index === j}
              key={s.id}
              aria-label={'精选 ' + title(items.find((d) => d.id === s.id)!)}
              onClick={() => change(j)}
            >
              <i />
            </button>
          ))}
        </div>
        <button aria-label="上一条精选" className="round" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <button aria-label="下一条精选" className="round" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
    </section>
  )
}
function Filters({
  items,
  query,
  update,
  close,
}: {
  items: Item[]
  query: Query
  update: (s: Partial<Query>) => void
  close: () => void
}) {
  const [brand, changeBrand] = useState(query.brand)
  const [metric, changeMetric] = useState(query.metric)
  const brands = [...new Set(items.map((x) => x.brand))].sort()
  const ids = [...new Set(items.flatMap(metricIds))]
  const amount = items.filter(
    (x) => (!brand || x.brand === brand) && (!metric || metricIds(x).includes(metric)),
  ).length
  return (
    <Modal label="筛选器材" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          update({
            brand,
            metric,
            order: metric
              ? 'latest'
              : query.order === 'high' || query.order === 'low'
                ? 'latest'
                : query.order,
          })
          close()
        }}
      >
        <label>
          品牌
          <select value={brand} onChange={(e) => changeBrand(e.target.value)}>
            <option value="">全部品牌</option>
            {brands.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
        <label>
          包含指标
          <select value={metric} onChange={(e) => changeMetric(e.target.value)}>
            <option value="">所有指标</option>
            {ids.map((k) => (
              <option value={k} key={k}>
                {metrics[k].group} · {metrics[k].name}
              </option>
            ))}
          </select>
        </label>
        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={() => {
              changeBrand('')
              changeMetric('')
            }}
          >
            重置
          </button>
          <button className="button primary">显示 {amount} 款器材</button>
        </div>
      </form>
    </Modal>
  )
}
export function Library({
  items,
  selection,
  query,
  update,
  grid,
  setGrid,
}: {
  items: Item[]
  selection: Selection
  query: Query
  update: (q: Partial<Query>) => void
  grid: boolean
  setGrid: (b: boolean) => void
}) {
  const [filter, setFilter] = useState(false)
  const { category, metric, brand, order, q } = query
  const categoryItems = items.filter((d) => (!category || category === d.category) && searchItem(d, q))
  const result = categoryItems.filter(
    (d) => (!brand || d.brand === brand) && (!metric || metricIds(d).includes(metric)),
  )
  const first = (d: Item) => byMetric(d, metric)[0].values[metric]
  if (order === 'oldest')
    result.sort(
      (a, b) => Number(Boolean(a.reprint)) - Number(Boolean(b.reprint)) || a.date.localeCompare(b.date),
    )
  if (order === 'name') result.sort((a, b) => title(a).localeCompare(title(b)))
  if (metric && (order === 'high' || order === 'low'))
    result.sort((a, b) => (order === 'high' ? -1 : 1) * (first(a) - first(b)))
  return (
    <>
      {!q && <Featured items={items} />}
      <section id="library" className="library">
        <div className="section-head">
          <div>
            <h2>{q ? '搜索结果' : '器材库'}</h2>
            <span className="number">{result.length}</span>
          </div>
          <div className="view-tools">
            <label className="sort">
              <ArrowDownWideNarrow size={16} />
              <select
                aria-label="排序"
                value={order}
                onChange={(e) => update({ order: e.target.value as Query['order'] })}
              >
                <option value="latest">最新实测</option>
                <option value="oldest">最早实测</option>
                <option value="name">名称 A–Z</option>
                {metric && (
                  <>
                    <option value="high">首项降序</option>
                    <option value="low">首项升序</option>
                  </>
                )}
              </select>
            </label>
            <div className="switch">
              <button
                type="button"
                aria-label="网格视图"
                aria-pressed={grid}
                onClick={() => setGrid(true)}
              >
                <LayoutGrid />
              </button>
              <button
                type="button"
                aria-label="列表视图"
                aria-pressed={!grid}
                onClick={() => setGrid(false)}
              >
                <Rows3 />
              </button>
            </div>
          </div>
        </div>
        <div className="toolbar">
          <CategoryTabs
            category={category}
            setCategory={(c) =>
              update({
                category: c,
                brand: '',
                metric: '',
                order: order === 'name' || order === 'oldest' ? order : 'latest',
              })
            }
          />
          <button
            className={'filter' + (brand || metric ? ' active' : '')}
            onClick={() => setFilter(true)}
            aria-label="筛选器材"
          >
            <SlidersHorizontal size={16} />
            <span>筛选</span>
            {(brand || metric) && <strong>{+!!brand + +!!metric}</strong>}
          </button>
        </div>
        {(brand || metric || q) && (
          <div className="chips">
            {q && (
              <button onClick={() => update({ q: '' })}>
                “{q}”<X size={15} />
              </button>
            )}
            {brand && (
              <button onClick={() => update({ brand: '' })}>
                {brand}
                <X size={15} />
              </button>
            )}
            {metric && (
              <button onClick={() => update({ metric: '', order: 'latest' })}>
                {metrics[metric].name}
                <X size={15} />
              </button>
            )}
            <button onClick={() => update(clean)}>清除全部</button>
          </div>
        )}
        {metric && (
          <div className="muted filtered-note">
            按各器材该指标首组数据展示，测试条件可能不同。请在对比页选定具体工况。
          </div>
        )}
        <div
          className={grid ? 'cards' : 'cards rows'}
          style={{ '--items': result.length } as CSSProperties}
        >
          {result.map((item, i) => (
            <div key={item.id}>
              <Card item={item} selection={selection} index={i} metric={metric} />
              {metric && (
                <div className="filtered-value">
                  <MetaValue id={metric} latest={item.key} test={byMetric(item, metric)[0]} />
                  <small>{byMetric(item, metric)[0].label}</small>
                </div>
              )}
            </div>
          ))}
        </div>
        {!result.length && (
          <NoResults
            reset={() => update(clean)}
            caption={category ? '未找到匹配的' + categories[category] : undefined}
          />
        )}
        {filter && (
          <Filters items={categoryItems} query={query} update={update} close={() => setFilter(false)} />
        )}
      </section>
    </>
  )
}
