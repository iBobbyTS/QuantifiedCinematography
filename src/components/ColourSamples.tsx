import { ArrowUpRight } from 'lucide-react'
import { colourSamples, swatch, type ColourReading } from '../colour'
import { condition, title, timestamp } from '../library'
import { formatValue } from '../metrics'
import type { Run, Test } from '../schema'
import { Source } from './shared'

function Reading({ cell }: { cell?: ColourReading }) {
  if (!cell) return <span className="muted">未测</span>
  const { hue, sat } = cell
  const h = hue?.values.hue,
    s = sat?.values.sat
  return (
    <>
      <i aria-hidden="true" style={{ backgroundColor: swatch(h, s) }} />
      <div>
        {hue ? (
          <Source source={hue.source} at={hue.at} desc={'实测色相 · ' + hue.date}>
            H{formatValue(h!)}
          </Source>
        ) : (
          'H —'
        )}
        {sat ? (
          <Source source={sat.source} at={sat.at} desc={'实测饱和度 · ' + sat.date}>
            S{formatValue(s!)}
          </Source>
        ) : (
          'S —'
        )}
      </div>
      {[...new Set([hue, sat])].map(
        (t, i) =>
          t && (
            <Source source={t.source} at={t.at} key={i}>
              <small>
                {t.date} · {timestamp(t.at)}
                <ArrowUpRight size={12} />
              </small>
            </Source>
          ),
      )}
    </>
  )
}

export function ColourSamples({
  runs,
  all = true,
  selected,
}: {
  runs: Run[]
  all?: boolean
  selected?: Test[]
}) {
  const rows = colourSamples(runs, all, selected)
  if (!rows.length) return null
  const same = runs.length > 1 && runs.every((x) => x.id === runs[0].id)
  return (
    <section className="colour-samples" aria-label="色光样本对照">
      <h3>色光样本对照</h3>
      <p>H 为色相角，S 为饱和度百分比。色块用相同明度的 HSV 示意读数差异，实际光色请看原片。</p>
      <div className="scroll" tabIndex={0} role="region" aria-label="目标和各灯色相与饱和度">
        <table>
          <thead>
            <tr>
              <th>目标样本</th>
              {runs.map((r, i) => (
                <th key={i}>
                  {title(r)}
                  {same && ' · 第 ' + (i + 1) + ' 列'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ hue, sat, cells, source }, i) => (
              <tr key={i}>
                <th scope="row">
                  <Source source={source.source} at={source.at} desc={condition(source)}>
                    <i aria-hidden="true" style={{ backgroundColor: swatch(hue, sat) }} />
                    {source.label} <ArrowUpRight size={12} />
                    <small>{condition(source)}</small>
                  </Source>
                </th>
                {cells.map((cell, j) => (
                  <td key={j}>
                    <Reading cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
