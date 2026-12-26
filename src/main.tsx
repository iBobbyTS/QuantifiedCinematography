import { useEffect, useMemo, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bookmark,
  Search,
  Moon,
  Sun,
  ArrowUp,
  ChevronRight,
  Plus,
  Info,
  Download,
  X,
} from 'lucide-react'
import { originals } from './data'
import type { Video } from './schema'
import { catalog, combine, title, channel, csv } from './library'
import { Card, Modal, download } from './components/shared'
import { Library, clean } from './components/Library'
import { reportView } from './reportView'
import { Report } from './components/Report'
import { Compare, CompareTray, Picker } from './components/Compare'
import { Videos } from './components/Videos'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './style.css'
const Entry = lazy(() => import('./components/Entry').then((m) => ({ default: m.Entry })))
function read<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem('qc-' + key)
    return s ? JSON.parse(s) : fallback
  } catch {
    return fallback
  }
}
function persist(key: string, value: unknown) {
  try {
    localStorage.setItem('qc-' + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
type Shared = { entries: Video[]; enabled: boolean }
async function sharedData(): Promise<Shared> {
  const response = await fetch('./api/records', { cache: 'no-store' })
  if (response.status === 404 || !response.headers.get('content-type')?.includes('application/json'))
    return { entries: [], enabled: false }
  if (!response.ok) throw Error('共享库读取失败')
  const body = await response.json()
  catalog(combine([...originals, ...body.entries]))
  return body
}
function localWith(shared: Video[]) {
  const own = read<Video[]>('records', [])
  const additions: Video[] = []
  const rejected: Video[] = []
  for (const raw of own) {
    try {
      catalog(combine([...originals, ...shared, ...additions, raw]))
      additions.push(raw)
    } catch {
      rejected.push(raw)
    }
  }
  return { additions, rejected }
}
function App() {
  const [hash, navigate] = useState(location.hash)
  const [path] = hash.split('?')
  const [page = '', id, runKey = ''] = path.replace(/^#\/?/, '').split('/')
  const [info, setInfo] = useState(false)
  const [search, open] = useState(false)
  const [prefs, configure] = useState<Shared>({ entries: [], enabled: false })
  const [local, refresh] = useState(() => localWith([]))
  const [error, errorMessage] = useState('')
  const [notice, message] = useState('')
  const [query, update] = useState(clean)
  const [grid, setGrid] = useState(() => read('grid', true))
  const [light, lightMode] = useState(document.documentElement.dataset.theme === 'light')
  const [selection, setSelection] = useState(() => read<string[]>('compare', []))
  const [saved, save] = useState(() => read<string[]>('favorites', []))
  const videos = useMemo(
    () => combine([...originals, ...prefs.entries, ...local.additions]),
    [prefs, local],
  )
  const items = useMemo(() => catalog(videos), [videos])
  const selected = selection.filter((k) => items.some((d) => d.id === k))
  const chosen = selected.map((k) => items.find((d) => d.id === k)!)
  const item = items.find((d) => d.id === id)
  const favorites = items.filter((d) => saved.includes(d.id))
  const change = (k: string[]) => {
    persist('compare', k)
    setSelection(k)
  }
  const actions = {
    selected,
    toggle: (id: string) => {
      if (selected.includes(id)) change(selected.filter((k) => k !== id))
      else if (chosen.length < 4) change([...selected, id])
      else message('最多对比四款器材，请先移除一款。')
    },
  }
  useEffect(() => {
    sharedData()
      .then((v) => {
        configure(v)
        refresh(localWith(v.entries))
      })
      .catch(() => errorMessage('共享记录暂不可用，当前仅显示内置与本机记录。'))
    function route() {
      navigate(location.hash)
      open(false)
      setInfo(false)
    }
    function hotkey(e: KeyboardEvent) {
      if (
        document.querySelector('dialog[open]') ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      )
        return
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) {
        e.preventDefault()
        open(true)
      }
    }
    addEventListener('hashchange', route)
    addEventListener('keydown', hotkey)
    return () => {
      removeEventListener('hashchange', route)
      removeEventListener('keydown', hotkey)
    }
  }, [])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => message(''), 3800)
      return () => clearTimeout(t)
    }
  }, [notice])
  useEffect(() => {
    document.title =
      (item
        ? title(item)
        : ((
            { compare: '数据对比', videos: '原片索引', saved: '我的收藏', entry: '录入测试' } as Record<
              string,
              string
            >
          )[page] ?? '影像器材实测库')) + ' · Quantified Cinematography'
    window.scrollTo(0, 0)
  }, [path, item?.model, item?.brand])
  function restore(records: Video[]) {
    catalog(combine([...videos, ...records]))
    if (records.some((v) => !v.devices.length || v.devices.some((d) => d.cover !== undefined)))
      throw Error('仅可导入本机备份和不带封面的新增批次。')
    const next = [...local.additions, ...local.rejected, ...records]
    if (!persist('records', next)) throw Error('未能写入本机，请检查浏览器存储空间。')
    refresh(localWith(prefs.entries))
  }
  async function addVideo(v: Video, token: string) {
    if (token) {
      const r = await fetch('./api/records', {
        method: 'POST',
        body: JSON.stringify(v),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      })
      if (!r.ok) throw Error(r.status === 401 ? '密钥无效' : '未保存，请刷新并检查重复记录。')
      const data = await sharedData()
      configure(data)
      refresh(localWith(data.entries))
    } else {
      restore([v])
    }
  }
  const nav = [
    ['', '器材库'],
    ['compare', '数据对比'],
    ['videos', '原片索引'],
  ]
  const home = () => {
    update(clean)
    if (!page) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const linkHome = '#/'
  return (
    <div className={selected.length && page !== 'compare' ? 'app has-tray' : 'app'}>
      <header className="top">
        <div className="shell">
          <a href={linkHome} className="logo" onClick={home}>
            <img src="./mark.svg" alt="" />
            <span>
              Quantified <b>Cinematography</b>
            </span>
          </a>
          <nav>
            {nav.map(([k, v]) => (
              <a
                key={k}
                href={'#/' + k}
                onClick={k === '' ? home : undefined}
                aria-current={page === k || (!k && page === 'device') ? 'page' : undefined}
              >
                {v}
                {k === 'compare' && selected.length > 0 && <i>{chosen.length}</i>}
              </a>
            ))}
          </nav>
          <div className="utilities">
            <button className="search-button" aria-label="搜索器材" onClick={() => open(true)}>
              <Search size={16} />
              <span>搜索器材</span>
              <kbd>/</kbd>
            </button>
            <a
              className="icon"
              aria-label="我的收藏"
              title="我的收藏"
              href="#/saved"
              aria-current={page === 'saved' ? 'page' : undefined}
            >
              <Bookmark fill={page === 'saved' ? 'currentColor' : 'none'} />
            </a>
            <button
              type="button"
              className="icon"
              title={light ? '深色模式' : '浅色模式'}
              aria-label={light ? '切换深色模式' : '切换浅色模式'}
              onClick={() => {
                const mode = light ? 'dark' : 'light'
                lightMode(!light)
                document.documentElement.dataset.theme = mode
                try {
                  localStorage.setItem('qc-theme', mode)
                } catch {}
              }}
            >
              {light ? <Moon /> : <Sun />}
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {error && (
          <div role="alert" className="error">
            {error}
            <button type="button" onClick={() => errorMessage('')}>
              <X size={16} />
            </button>
          </div>
        )}
        {!!local.rejected.length && (
          <button
            className="error"
            onClick={() => download('unmerged.json', JSON.stringify(local.rejected))}
          >
            本机有 {local.rejected.length} 条冲突记录未合并，点击下载备份。
          </button>
        )}
        {page === '' ? (
          <Library
            items={items}
            selection={actions}
            query={query}
            update={(q) => update({ ...query, ...q })}
            grid={grid}
            setGrid={(b) => {
              persist('grid', b)
              setGrid(b)
            }}
          />
        ) : page === 'device' && item ? (
          <Report
            key={item.id}
            item={item}
            runKey={runKey}
            view={reportView(hash, (updated) => {
              history.replaceState(history.state, '', updated)
              navigate(updated)
            })}
            selection={actions}
            saved={saved.includes(id)}
            mark={() => {
              const next = saved.includes(id) ? saved.filter((k) => k !== id) : [...saved, id]
              save(next)
              persist('favorites', next)
            }}
          />
        ) : page === 'compare' ? (
          <Compare chosen={chosen} selection={actions} items={items} clear={() => change([])} />
        ) : page === 'videos' ? (
          <Videos videos={videos} />
        ) : page === 'entry' ? (
          <Suspense fallback={<p>载入录入表单…</p>}>
            <Entry
              items={items}
              videos={videos}
              enabled={prefs.enabled}
              save={addVideo}
              restore={restore}
            />
          </Suspense>
        ) : page === 'saved' ? (
          <>
            <div className="page-head">
              <h1>我的收藏</h1>
              <p className="subtitle">收藏保存在当前浏览器中。</p>
            </div>
            <div className="cards">
              {favorites.map((d, i) => (
                <div key={d.id}>
                  <Card item={d} selection={actions} index={i} />
                </div>
              ))}
            </div>
            {!favorites.length && (
              <div className="empty">
                <Bookmark />
                <h3>还没有收藏</h3>
                <p>在器材详情页点按书签即可收藏。</p>
                <a className="button" href={linkHome}>
                  浏览器材库
                </a>
              </div>
            )}
          </>
        ) : (
          <div className="empty">
            <h2>未找到这个页面</h2>
            <a href={linkHome}>返回器材库</a>
          </div>
        )}
      </main>
      <footer className="shell">
        <div>
          <a href={channel} target="_blank" rel="noreferrer">
            B 站 · 家硕_JiashuoMedia
          </a>
          <span>影像器材实测库</span>
        </div>
        <div>
          <button type="button" onClick={() => setInfo(true)}>
            <Info size={15} />
            数据说明
          </button>
          <a href="#/entry">
            <Plus size={16} />
            录入测试
          </a>
          <button
            title="导出所有批次"
            onClick={() => download('all-measurements.csv', csv(items.flatMap((d) => d.runs)))}
          >
            <Download size={15} />
            导出数据
          </button>
          <button aria-label="回到顶部" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <ArrowUp size={17} />
          </button>
        </div>
      </footer>
      {page !== 'compare' && <CompareTray items={chosen} selection={actions} clear={() => change([])} />}
      {search && (
        <Picker
          items={items}
          label="搜索器材"
          onChoose={(d) => {
            location.hash = '/device/' + d.id
          }}
          close={() => open(false)}
        />
      )}
      {info && (
        <Modal label="数据说明" close={() => setInfo(false)}>
          <p>
            本库仅整理家硕_JiashuoMedia
            在哔哩哔哩发布或署名的器材实测。联合投稿仅采用家硕负责的技术测试片段。点击读数或时间码，前往测量当时的画面。视频中疑似误标的内容单独说明。
          </p>
          <h3>版本与条件</h3>
          <p>
            同一型号、工况、条件与指标取最新的非空实测。以实测日为先，缺省使用原片发布日期。同片同日优先本次测试，再按批次号从大到小取值。历史汇总表的引用另有标记，仅出现在汇总表中的型号排在器材库末尾。切换测试批次可还原单次数据。
          </p>
          <h3>可比性</h3>
          <p>
            动态范围需核对信噪比阈值、编码和降噪。镜头需核对机身、光圈及标板。灯光需核对距离、色温与附件。未标出的条件并不代表相同。卡片展示代表工况，不作综合评分。
          </p>
          <a className="link" href="#/videos" onClick={() => setInfo(false)}>
            查看 {videos.length} 期原片
            <ChevronRight size={15} />
          </a>
          {local.additions.length > 0 && (
            <button
              className="button"
              onClick={() => download('local-records.json', JSON.stringify(local.additions, null, 2))}
            >
              备份本机记录
            </button>
          )}
        </Modal>
      )}
      {notice && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
