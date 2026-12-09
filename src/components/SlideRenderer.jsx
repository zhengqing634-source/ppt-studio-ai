/**
 * SlideRenderer — 幻灯片渲染（编辑器/缩略图/演示模式共用）
 */
import React, { useMemo } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'

function renderFormula(latex, color) {
  try {
    return { __html: katex.renderToString(latex, { throwOnError: false, displayMode: true, output: 'html' }) }
  } catch {
    return { __html: `<span style="color:${color}">${latex}</span>` }
  }
}

function ChartView({ props, w, h }) {
  const data = props.data || { labels: [], series: [] }
  const colors = props.palette || ['#8FC7FF', '#7FD6BD', '#F0B429', '#FF7B72']
  const type = props.chartType || 'bar'
  const values = data.series?.[0]?.values || []
  const max = Math.max(1, ...values, ...(data.series || []).flatMap((s) => s.values || []))

  if (type === 'pie') {
    const total = values.reduce((a, b) => a + b, 0) || 1
    let acc = 0
    const r = Math.min(w, h) * 0.32
    const cx = w / 2 - r - 10
    const cy = h / 2
    const slices = values.map((v, i) => {
      const a0 = (acc / total) * Math.PI * 2
      acc += v
      const a1 = (acc / total) * Math.PI * 2
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0)
      const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1)
      return <path key={i} d={`M${cx},${cy} L${x0},${y0} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1},${y1} Z`} fill={colors[i % colors.length]} opacity={0.9} />
    })
    return (
      <svg width={w} height={h} style={{ display: 'block' }}>
        {slices}
        {(data.labels || []).map((lb, i) => (
          <g key={lb + i}>
            <rect x={w * 0.62} y={18 + i * 26} width={12} height={12} rx={3} fill={colors[i % colors.length]} />
            <text x={w * 0.62 + 20} y={29 + i * 26} fontSize={13} fill="#8A97A8">{`${lb} ${values[i]}%`}</text>
          </g>
        ))}
      </svg>
    )
  }

  const bw = (w - 60) / Math.max(1, data.labels?.length || 1)
  return (
    <svg width={w} height={h} style={{ display: 'block' }}>
      {props.title && <text x={8} y={18} fontSize={13} fill="#8A97A8">{props.title}</text>}
      {(data.labels || []).map((lb, i) => (
        <text key={lb} x={40 + i * bw + bw / 2} y={h - 10} fontSize={11} fill="#8A97A8" textAnchor="middle">{lb}</text>
      ))}
      {type === 'bar'
        ? (data.series || []).flatMap((s, si) =>
            (s.values || []).map((v, i) => {
              const bh = ((h - 50) * v) / max
              return <rect key={`${si}-${i}`} x={40 + i * bw + si * (bw / (data.series.length + 1)) + 6} y={h - 26 - bh} width={bw / (data.series.length + 1) - 6} height={bh} rx={3} fill={colors[si % colors.length]} opacity={0.9} />
            })
          )
        : (data.series || []).map((s, si) => {
            const pts = (s.values || []).map((v, i) => `${40 + i * bw + bw / 2},${h - 26 - ((h - 50) * v) / max}`).join(' ')
            return (
              <g key={si}>
                <polyline points={pts} fill="none" stroke={colors[si % colors.length]} strokeWidth={2.5} />
                {(s.values || []).map((v, i) => <circle key={i} cx={40 + i * bw + bw / 2} cy={h - 26 - ((h - 50) * v) / max} r={3.5} fill={colors[si % colors.length]} />)}
              </g>
            )
          })}
    </svg>
  )
}

function ElementView({ el }) {
  const p = el.props || {}
  const base = { position: 'absolute', left: el.x, top: el.y, width: el.w, height: el.h }
  if (el.type === 'text') {
    return (
      <div style={{ ...base, fontSize: p.size || 20, fontWeight: p.weight || 400, color: p.color || '#111', textAlign: p.align || 'left', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflow: 'hidden', fontFamily: p.font === 'mono' ? 'ui-monospace,monospace' : p.font === 'serif' ? 'Georgia,serif' : p.font === 'display' ? "'Sora','Noto Sans SC',sans-serif" : "'Manrope','Noto Sans SC',sans-serif" }}>
        {p.text}
      </div>
    )
  }
  if (el.type === 'shape') {
    const radius = p.shape === 'ellipse' ? '50%' : p.shape === 'roundRect' ? `${p.radius || 12}px` : p.shape === 'star' ? '4px' : 0
    const clip = p.shape === 'triangle' ? 'polygon(50% 0%, 100% 100%, 0% 100%)' : p.shape === 'arrow' ? 'polygon(0 35%, 60% 35%, 60% 10%, 100% 50%, 60% 90%, 60% 65%, 0 65%)' : p.shape === 'quote' ? 'polygon(0 0, 100% 0, 100% 85%, 25% 85%, 12% 100%, 12% 85%, 0 85%)' : undefined
    return (
      <div style={{ ...base, background: p.fill || 'transparent', borderRadius: radius, clipPath: clip, border: p.stroke && p.stroke !== 'transparent' ? `${p.strokeWidth || 1}px solid ${p.stroke}` : 'none', opacity: p.opacity ?? 1 }} />
    )
  }
  if (el.type === 'image') {
    return <img src={p.src} alt="" style={{ ...base, objectFit: p.fit || 'contain', borderRadius: p.radius || 0 }} draggable={false} />
  }
  if (el.type === 'chart') {
    return <div style={base}><ChartView props={p} w={el.w} h={el.h} /></div>
  }
  if (el.type === 'table') {
    const rows = p.rows || []
    return (
      <div style={{ ...base, overflow: 'hidden' }}>
        <table style={{ width: '100%', height: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri}>
                {r.map((c, ci) => (
                  <td key={ci} style={{ border: '1px solid rgba(130,145,165,0.5)', padding: '6px 10px', background: ri === 0 ? 'rgba(143,199,255,0.14)' : 'transparent' }}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  if (el.type === 'formula') {
    return <div style={{ ...base, color: '#111' }} dangerouslySetInnerHTML={renderFormula(p.latex || '', '#111')} />
  }
  if (el.type === 'icon') {
    return (
      <svg viewBox="0 0 24 24" style={{ ...base, fill: p.color || '#8FC7FF' }}>
        <path d={p.iconPath || 'M12 2l8 3v6c0 5-3.5 9.4-8 11-4.5-1.6-8-6-8-11V5l8-3z'} />
      </svg>
    )
  }
  return null
}

/**
 * @param {{slide: object, width?: number, height?: number, scale?: number, selectedIds?: string[], onSelect?: Function, interactive?: boolean}} props
 */
export default function SlideRenderer({ slide, width = 1280, height = 720, scale = 1, selectedIds = [], onSelect, interactive = false, showGuides = null }) {
  const els = useMemo(() => [...(slide?.elements || [])].sort((a, b) => (a.z ?? 0) - (b.z ?? 0)), [slide])
  return (
    <div
      className="slide-canvas"
      style={{ width: width * scale, height: height * scale, overflow: 'hidden' }}
      onMouseDown={(e) => { if (interactive && e.target === e.currentTarget) onSelect?.([]) }}
    >
      <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'relative', background: slide?.background?.color || '#fff' }}>
        {els.map((el) => (
          <div
            key={el.id}
            className={`slide-el${el.locked ? ' locked' : ''}`}
            style={{ left: el.x, top: el.y, width: el.w, height: el.h, transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined, zIndex: el.z ?? 0 }}
            onMouseDown={(e) => interactive && onSelect?.(el, e)}
          >
            <ElementView el={el} />
            {interactive && selectedIds.includes(el.id) && (
              <>
                <div className="sel-frame" />
                {!el.locked && ['nw', 'ne', 'sw', 'se'].map((pos) => (
                  <div
                    key={pos}
                    className="handle"
                    style={{
                      left: pos.includes('w') ? -5 : undefined,
                      right: pos.includes('e') ? -5 : undefined,
                      top: pos.includes('n') ? -5 : undefined,
                      bottom: pos.includes('s') ? -5 : undefined
                    }}
                    onMouseDown={(e) => onSelect?.(el, e, pos)}
                  />
                ))}
              </>
            )}
          </div>
        ))}
        {showGuides?.v != null && <div className="guide-v" style={{ left: showGuides.v }} />}
        {showGuides?.h != null && <div className="guide-h" style={{ top: showGuides.h }} />}
      </div>
    </div>
  )
}
