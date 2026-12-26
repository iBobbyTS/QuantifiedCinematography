import { useState } from 'react'
import { ArrowUpRight, ChevronRight, Play } from 'lucide-react'
import { type Video, type Category, categories } from '../schema'
import { searchVideo, timestamp } from '../library'
import { CategoryTabs, NoResults, SearchField, Source } from './shared'

export function Videos({ videos }: { videos: Video[] }) {
  const [q, set] = useState('')
  const [category, cat] = useState<Category | ''>('')
  const [only, toggle] = useState(true)
  const results = videos.filter(
    (v) =>
      (!category || v.category === category || v.devices.some((d) => d.category === category)) &&
      (!only || v.devices.length > 0) &&
      searchVideo(v, q),
  )
  return (
    <>
      <div className="page-head">
        <h1>原片索引</h1>
        <p className="subtitle">
          家硕_JiashuoMedia 的 B 站投稿。标题直达首个收录片段，右侧时间码可逐段核对。
        </p>
      </div>
      <div className="toolbar source-filters">
        <CategoryTabs category={category} setCategory={cat} />
        <SearchField value={q} set={set} placeholder="标题、型号、条件或 BV 号" />
      </div>
      <div className="between">
        <span className="muted">{results.length} 期</span>
        <label className="check">
          <input type="checkbox" checked={only} onChange={(e) => toggle(e.target.checked)} />
          仅有实测数据
        </label>
      </div>
      <div className="video-list">
        {results.map((v) => {
          const times = [...new Set(v.devices.flatMap((d) => d.measurements.map((t) => t.at)))].sort(
            (a, b) => a - b,
          )
          return (
            <article key={v.bvid}>
              <div>
                <time>{v.date}</time>
                <small>{categories[v.category]}</small>
              </div>
              <div>
                <Source source={v} at={times[0] ?? v.excludedAt ?? 0}>
                  <h3>
                    {v.title} <ArrowUpRight size={16} />
                  </h3>
                </Source>
                {v.excluded ? (
                  <p>未录入 · {v.excluded}</p>
                ) : (
                  <div className="device-links">
                    {v.devices.map((d) => (
                      <a
                        key={d.id + ':' + d.batch}
                        href={'#/device/' + d.id + '/' + v.bvid + '-' + d.batch}
                      >
                        {d.brand} {d.model}
                        {v.devices.some((other) => other.id === d.id && other.batch !== d.batch) &&
                          ' · ' + (d.batchName ?? '第 ' + d.batch + ' 组')}
                        <ChevronRight size={13} />
                      </a>
                    ))}
                  </div>
                )}
                <small>
                  {v.bvid}　·　{timestamp(v.duration)}
                </small>
              </div>
              <div className="times">
                {times.slice(0, 4).map((t) => (
                  <Source key={t} at={t} source={v} />
                ))}
                {times.length > 4 && (
                  <details>
                    <summary>其余 {times.length - 4} 段</summary>
                    {times.slice(4).map((t) => (
                      <Source key={t} source={v} at={t} />
                    ))}
                  </details>
                )}
                {times.length === 0 && (
                  <Source source={v} at={v.excludedAt ?? 0}>
                    <Play size={12} /> {timestamp(v.excludedAt ?? 0)}
                  </Source>
                )}
              </div>
            </article>
          )
        })}
      </div>
      {!results.length && (
        <NoResults
          caption="未找到匹配的原片"
          reset={() => {
            set('')
            cat('')
            toggle(false)
          }}
        />
      )}
    </>
  )
}
