import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import SlideRenderer from '../components/SlideRenderer'
import { useUi } from '../components/Ui'
import { SHAPES, ICONS, PALETTES, getPalette, SAMPLE_CHARTS, SLIDE_RATIOS } from '../lib/themes'
import { getProject, saveProject, saveWithVersion, uid, getTeam, addLocalComment, TEAM_BACKEND_ENABLED, putSnapshot } from '../lib/store'
import { exportPptx, exportPdfWindow, downloadBlob } from '../lib/exporters'
import { aiPolishText, aiDesignSuggestions, isAiReady } from '../lib/ai'
import useTitle from '../hooks/useTitle'

const GRID = 8

export default function Editor() {
  const { id } = useParams()
  const nav = useNavigate()
  const { toast, setDialog } = useUi()
  const [project, setProject] = useState(() => getProject(id))
  const [slideIdx, setSlideIdx] = useState(0)
  const [selected, setSelected] = useState([]) // element ids
  const [tool, setTool] = useState('select') // select|text|shape|image|table|chart|formula|icon
  const [pendingShape, setPendingShape] = useState('rect')
  const [guides, setGuides] = useState({})
  const [zoom, setZoom] = useState(0.62)
  const [rightTab, setRightTab] = useState('props') // props|design|collab|notes
  const [team, setTeam] = useState(() => getTeam(id))
  const [comment, setComment] = useState('')
  const historyRef = useRef({ stack: [], idx: -1 })
  const canvasRef = useRef(null)
  const dragRef = useRef(null)

  useTitle(`${project?.name || '项目'} · 编辑器｜PPT Studio AI`)

  /* ---------- 持久化与撤销 ---------- */
  const commit = useCallback((next, note) => {
    setProject((prev) => {
      const merged = typeof next === 'function' ? next(prev) : next
      const h = historyRef.current
      h.stack = h.stack.slice(0, h.idx + 1)
      h.stack.push(JSON.stringify(merged.slides))
      if (h.stack.length > 50) h.stack.shift()
      h.idx = h.stack.length - 1
      saveProject(merged)
      return merged
    })
    if (note) saveWithVersion(getProject(id), note)
  }, [id])

  useEffect(() => {
    const h = historyRef.current
    if (h.idx < 0 && project) {
      h.stack = [JSON.stringify(project.slides)]
      h.idx = 0
    }
  }, [project])

  const undo = useCallback(() => {
    const h = historyRef.current
    if (h.idx <= 0) return
    h.idx -= 1
    setProject((p) => {
      const next = { ...p, slides: JSON.parse(h.stack[h.idx]) }
      saveProject(next)
      return next
    })
    toast('已撤销')
  }, [toast])

  const redo = useCallback(() => {
    const h = historyRef.current
    if (h.idx >= h.stack.length - 1) return
    h.idx += 1
    setProject((p) => {
      const next = { ...p, slides: JSON.parse(h.stack[h.idx]) }
      saveProject(next)
      return next
    })
    toast('已重做')
  }, [toast])

  if (!project) {
    return (
      <div className="page container" style={{ padding: '4rem 0' }}>
        <h2>项目不存在或已被删除</h2>
        <Link className="btn btn--primary" to="/files">返回文件中心</Link>
      </div>
    )
  }

  const slide = project.slides[slideIdx] || project.slides[0]
  const selEls = (slide.elements || []).filter((e) => selected.includes(e.id))

  /* ---------- 元素操作 ---------- */
  const updateElements = (mutator, note) => {
    commit((p) => {
      const slides = p.slides.map((s, i) =>
        i === slideIdx ? { ...s, elements: mutator([...(s.elements || [])]) } : s
      )
      return { ...p, slides }
    }, note)
  }

  const addElement = (el) => {
    updateElements((els) => [...els, { id: `el-${uid()}`, rotation: 0, locked: false, groupId: null, z: els.length, ...el }])
    setTool('select')
  }

  const deleteSelected = () => {
    if (!selected.length) return
    updateElements((els) => els.filter((e) => !selected.includes(e.id) || e.locked))
    setSelected([])
    toast('已删除元素')
  }

  const duplicateSelected = () => {
    if (!selected.length) return
    updateElements((els) => {
      const copies = els.filter((e) => selected.includes(e.id)).map((e) => ({ ...JSON.parse(JSON.stringify(e)), id: `el-${uid()}`, x: e.x + 24, y: e.y + 24 }))
      return [...els, ...copies]
    })
  }

  const copyRef = useRef(null)
  const copySelected = () => {
    copyRef.current = selEls.map((e) => JSON.parse(JSON.stringify(e)))
    toast(`已复制 ${copyRef.current.length} 个元素`)
  }
  const paste = () => {
    if (!copyRef.current?.length) return
    updateElements((els) => [...els, ...copyRef.current.map((e) => ({ ...e, id: `el-${uid()}`, x: e.x + 16, y: e.y + 16 }))])
    toast('已粘贴')
  }

  const groupSelected = () => {
    if (selected.length < 2) return toast('请先选中至少 2 个元素', 'error')
    const gid = `g-${uid()}`
    updateElements((els) => els.map((e) => (selected.includes(e.id) ? { ...e, groupId: gid } : e)))
    toast('已组合')
  }
  const ungroupSelected = () => {
    updateElements((els) => els.map((e) => (selected.includes(e.id) ? { ...e, groupId: null } : e)))
    toast('已取消组合')
  }

  const setZ = (dir) => {
    updateElements((els) => {
      const sorted = [...els].sort((a, b) => (a.z ?? 0) - (b.z ?? 0))
      selected.forEach((id) => {
        const i = sorted.findIndex((e) => e.id === id)
        if (i < 0) return
        const [el] = sorted.splice(i, 1)
        if (dir === 'up') sorted.splice(Math.min(sorted.length, i + 1), 0, el)
        else if (dir === 'down') sorted.splice(Math.max(0, i - 1), 0, el)
        else if (dir === 'top') sorted.push(el)
        else sorted.unshift(el)
      })
      return sorted.map((e, i) => ({ ...e, z: i }))
    })
  }

  const align = (mode) => {
    if (!selEls.length) return
    const R = SLIDE_RATIOS[project.ratio || '16:9']
    updateElements((els) => els.map((e) => {
      if (!selected.includes(e.id)) return e
      if (mode === 'left') return { ...e, x: 0 }
      if (mode === 'hcenter') return { ...e, x: Math.round((R.w - e.w) / 2) }
      if (mode === 'right') return { ...e, x: R.w - e.w }
      if (mode === 'top') return { ...e, y: 0 }
      if (mode === 'vcenter') return { ...e, y: Math.round((R.h - e.h) / 2) }
      if (mode === 'bottom') return { ...e, y: R.h - e.h }
      return e
    }))
    toast('已对齐')
  }

  /* ---------- 拖拽 / 缩放 ---------- */
  const onCanvasMouseDown = (el, e, handle) => {
    e.stopPropagation()
    if (el.locked) return
    const groupEls = el.groupId ? slide.elements.filter((x) => x.groupId === el.groupId) : [el]
    if (!e.shiftKey && !selected.includes(el.id)) setSelected(groupEls.map((x) => x.id))
    else if (e.shiftKey) setSelected((s) => (s.includes(el.id) ? s.filter((x) => x !== el.id) : [...s, el.id]))
    dragRef.current = {
      mode: handle ? 'resize' : 'move',
      handle,
      startX: e.clientX, startY: e.clientY,
      origin: groupEls.map((x) => ({ id: x.id, x: x.x, y: x.y, w: x.w, h: x.h })),
      moved: false
    }
  }

  useEffect(() => {
    const move = (e) => {
      const d = dragRef.current
      if (!d || !project) return
      const dx = (e.clientX - d.startX) / zoom
      const dy = (e.clientY - d.startY) / zoom
      if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true
      setGuides({})
      setProject((p) => {
        const slides = p.slides.map((s, i) => {
          if (i !== slideIdx) return s
          return {
            ...s,
            elements: (s.elements || []).map((el) => {
              const o = d.origin.find((z) => z.id === el.id)
              if (!o) return el
              if (d.mode === 'move') {
                let nx = Math.round((o.x + dx) / GRID) * GRID
                let ny = Math.round((o.y + dy) / GRID) * GRID
                // 智能辅助线：与画布中心对齐时吸附
                const R = SLIDE_RATIOS[p.ratio || '16:9']
                if (Math.abs(nx + el.w / 2 - R.w / 2) < 6) nx = Math.round(R.w / 2 - el.w / 2)
                if (Math.abs(ny + el.h / 2 - R.h / 2) < 6) ny = Math.round(R.h / 2 - el.h / 2)
                return { ...el, x: nx, y: ny }
              }
              // resize（se/handles）
              const next = { ...el }
              if (d.handle?.includes('e')) next.w = Math.max(24, Math.round((o.w + dx) / GRID) * GRID)
              if (d.handle?.includes('s')) next.h = Math.max(18, Math.round((o.h + dy) / GRID) * GRID)
              if (d.handle?.includes('w')) { next.w = Math.max(24, Math.round((o.w - dx) / GRID) * GRID); next.x = Math.round((o.x + dx) / GRID) * GRID }
              if (d.handle?.includes('n')) { next.h = Math.max(18, Math.round((o.h - dy) / GRID) * GRID); next.y = Math.round((o.y + dy) / GRID) * GRID }
              return next
            })
          }
        })
        return { ...p, slides }
      })
    }
    const up = () => {
      const d = dragRef.current
      dragRef.current = null
      if (d?.moved) saveProject(getProject(id))
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
  }, [slideIdx, zoom, project?.ratio, id])

  /* ---------- 快捷键 ---------- */
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo() }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveWithVersion(getProject(id), '快捷键保存'); toast('已保存并创建版本') }
      else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelected() }
      else if (mod && e.key.toLowerCase() === 'c') { copySelected() }
      else if (mod && e.key.toLowerCase() === 'v') { paste() }
      else if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); setSelected((slide.elements || []).map((x) => x.id)) }
      else if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); e.shiftKey ? ungroupSelected() : groupSelected() }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected() }
      else if (e.key === 'Escape') { setSelected([]); setTool('select') }
      else if (e.key === 'F5') { e.preventDefault(); nav(`/present/${id}`) }
      else if (e.key.startsWith('Arrow') && selected.length) {
        e.preventDefault()
        const d = e.shiftKey ? 10 : 1
        const map = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }
        const [dx, dy] = map[e.key]
        updateElements((els) => els.map((el) => (selected.includes(el.id) && !el.locked ? { ...el, x: el.x + dx, y: el.y + dy } : el)))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  /* ---------- 幻灯片操作 ---------- */
  const addSlide = (layout = 'bullets') => {
    const p = getPalette(project.paletteId)
    const newSlide = {
      id: `slide-${uid()}`,
      title: '新页面',
      layout,
      background: { type: 'color', color: p.bg },
      transition: 'fade',
      notes: '',
      elements: [
        { id: `el-${uid()}`, type: 'text', x: 84, y: 78, w: 1110, h: 84, rotation: 0, locked: false, groupId: null, z: 0, props: { text: '新页面标题', size: 38, weight: 800, color: p.text, font: 'display', align: 'left' } }
      ]
    }
    commit((proj) => {
      const slides = [...proj.slides]
      slides.splice(slideIdx + 1, 0, newSlide)
      return { ...proj, slides }
    })
    setSlideIdx(slideIdx + 1)
    toast('已新增页面')
  }

  const deleteSlide = (i) => {
    if (project.slides.length <= 1) return toast('至少保留一页', 'error')
    commit((proj) => ({ ...proj, slides: proj.slides.filter((_, x) => x !== i) }))
    setSlideIdx(Math.max(0, slideIdx - 1))
    toast('已删除页面')
  }

  const updateSlide = (patch) => {
    commit((proj) => ({ ...proj, slides: proj.slides.map((s, i) => (i === slideIdx ? { ...s, ...patch } : s)) }))
  }

  const updateSelectedProps = (patch) => {
    updateElements((els) => els.map((e) => (selected.includes(e.id) ? { ...e, props: { ...e.props, ...patch } } : e)))
  }

  const updateSelectedFrame = (patch) => {
    updateElements((els) => els.map((e) => (selected.includes(e.id) ? { ...e, ...patch } : e)))
  }

  /* ---------- AI 设计助手 ---------- */
  const [designOpts, setDesignOpts] = useState([])
  const runDesign = async (kind) => {
    if (kind === 'beautify') {
      const p = getPalette(project.paletteId)
      const variants = [
        { name: '方案 A · 强调标题', accent: p.accent, titleScale: 1.12 },
        { name: '方案 B · 强调数据', accent: p.accent2, titleScale: 1.0 },
        { name: '方案 C · 极简收敛', accent: p.sub, titleScale: 0.94 }
      ]
      setDesignOpts(variants)
      toast('已生成 3 个美化方案（右侧选择应用）')
      setRightTab('design')
      return
    }
    if (kind === 'polish') {
      const text = selEls.map((e) => e.props?.text || '').join('\n') || slide.elements.map((e) => e.props?.text || '').join('\n')
      if (!isAiReady()) return toast('文字 AI 优化需在「设置」中配置 AI 接口', 'error')
      try {
        const out = await aiPolishText(text)
        setDialog({
          title: 'AI 文字优化结果',
          body: <pre className="fine" style={{ whiteSpace: 'pre-wrap' }}>{out}</pre>,
          confirmText: '替换页面文字',
          onConfirm: () => {
            updateElements((els) => els.map((e, i) => (i === 0 && e.type === 'text' ? { ...e, props: { ...e.props, text: out } } : e)))
            toast('已应用优化文案')
          }
        })
      } catch (err) { toast(err.message, 'error') }
      return
    }
    if (kind === 'suggest') {
      if (!isAiReady()) return toast('AI 设计建议需在「设置」中配置 AI 接口', 'error')
      try {
        const s = await aiDesignSuggestions(slide.title || '', slide.elements.map((e) => e.props?.text || '').join('\n'))
        setDialog({ title: 'AI 设计建议', body: <div className="task-log">{(s.suggestions || []).map((x) => <div key={x} className="step">• {x}</div>)}</div> })
      } catch (err) { toast(err.message, 'error') }
    }
  }

  const applyDesign = (v) => {
    updateElements((els) => els.map((e) => {
      if (e.type === 'text' && e.props.weight >= 700) return { ...e, props: { ...e.props, size: Math.round((e.props.size || 20) * v.titleScale), color: v.accent } }
      return e
    }))
    toast(`已应用：${v.name}`)
  }

  /* ---------- 导出 ---------- */
  const doExportPptx = async () => {
    toast('开始导出 PPTX…')
    try {
      const blob = await exportPptx(project, { onProgress: (s) => toast(s) })
      downloadBlob(blob, `${project.name}.pptx`)
      toast('PPTX 已下载', 'ok')
    } catch (err) { toast(`导出失败：${err.message}`, 'error') }
  }

  const R = SLIDE_RATIOS[project.ratio || '16:9']

  return (
    <div className="editor-shell">
      {/* 顶部工具栏 */}
      <div className="toolbar">
        <Link to="/files" className="btn btn--sm btn--ghost">← 文件</Link>
        <strong style={{ fontSize: '0.95rem', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project.name}</strong>
        <div className="sep" />
        <button className="btn btn--sm" onClick={() => setTool('select')} title="选择 (V)">⬚ 选择</button>
        <button className="btn btn--sm" onClick={() => { setTool('text'); addElement({ type: 'text', x: 200, y: 160, w: 640, h: 110, props: { text: '双击编辑文字', size: 28, weight: 600, color: getPalette(project.paletteId).text, font: 'body', align: 'left' } }) }} title="文字 (T)">T 文字</button>
        <select className="select" style={{ width: 110, padding: '0.36rem 0.5rem' }} value={pendingShape} onChange={(e) => setPendingShape(e.target.value)}>
          {SHAPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <button className="btn btn--sm" onClick={() => addElement({ type: 'shape', x: 260, y: 220, w: 360, h: 200, props: { shape: pendingShape, fill: getPalette(project.paletteId).accent, opacity: 0.9, radius: 14 } })}>◇ 形状</button>
        <label className="btn btn--sm" style={{ cursor: 'pointer' }}>
          🖼 图片
          <input type="file" hidden accept="image/*" onChange={(e) => {
            const f = e.target.files[0]; e.target.value = ''
            if (!f) return
            const reader = new FileReader()
            reader.onload = () => addElement({ type: 'image', x: 220, y: 180, w: 560, h: 380, props: { src: reader.result, fit: 'contain', radius: 10 } })
            reader.readAsDataURL(f)
          }} />
        </label>
        <button className="btn btn--sm" onClick={() => addElement({ type: 'table', x: 240, y: 200, w: 720, h: 260, props: { rows: [['指标', '数值', '备注'], ['项目 A', '128', '示例'], ['项目 B', '256', '示例']] } })}>▦ 表格</button>
        <button className="btn btn--sm" onClick={() => addElement({ type: 'chart', x: 220, y: 180, w: 760, h: 420, props: { chartType: 'bar', title: '数据图表', data: SAMPLE_CHARTS.bar, palette: ['#8FC7FF', '#7FD6BD'] } })}>📈 图表</button>
        <button className="btn btn--sm" onClick={() => addElement({ type: 'formula', x: 320, y: 260, w: 560, h: 120, props: { latex: 'e^{i\\pi} + 1 = 0' } })}>∑ 公式</button>
        <div className="sep" />
        <button className="btn btn--sm" onClick={undo} title="撤销 (Ctrl+Z)">↶</button>
        <button className="btn btn--sm" onClick={redo} title="重做 (Ctrl+Y)">↷</button>
        <button className="btn btn--sm" onClick={copySelected} title="复制 (Ctrl+C)">⧉</button>
        <button className="btn btn--sm" onClick={duplicateSelected} title="创建副本 (Ctrl+D)">⧉+</button>
        <button className="btn btn--sm" onClick={deleteSelected} title="删除 (Del)">🗑</button>
        <div className="sep" />
        <button className="btn btn--sm" onClick={groupSelected} title="组合 (Ctrl+G)">组合</button>
        <button className="btn btn--sm" onClick={ungroupSelected}>解组</button>
        <button className="btn btn--sm" onClick={() => setZ('up')}>上移</button>
        <button className="btn btn--sm" onClick={() => setZ('down')}>下移</button>
        <div className="sep" />
        <button className="btn btn--sm" onClick={() => setZoom((z) => Math.max(0.3, z - 0.1))}>−</button>
        <span className="fine tnum">{Math.round(zoom * 100)}%</span>
        <button className="btn btn--sm" onClick={() => setZoom((z) => Math.min(1.4, z + 0.1))}>＋</button>
        <div style={{ flex: 1 }} />
        <button className="btn btn--sm" onClick={() => { saveWithVersion(project, '手动保存'); toast('已保存并创建版本') }}>💾 保存</button>
        <button className="btn btn--sm" onClick={() => nav(`/present/${id}`)}>▷ 演示</button>
        <button className="btn btn--sm" onClick={() => { const r = exportPdfWindow(project); if (!r.ok) toast(r.error, 'error') }}>PDF</button>
        <button className="btn btn--sm btn--primary" onClick={doExportPptx}>导出 PPTX</button>
      </div>

      <div className="editor-main">
        {/* 左：页面缩略图 + 图层 */}
        <aside className="editor-left">
          <div className="panel-head">页面 <button className="btn btn--sm" onClick={() => addSlide()}>＋</button></div>
          <div style={{ padding: '0.85rem', display: 'grid', gap: '0.75rem' }}>
            {project.slides.map((s, i) => (
              <div key={s.id} style={{ position: 'relative' }}>
                <div
                  className={`slide-thumb${i === slideIdx ? ' active' : ''}`}
                  style={{ width: '100%', ['--slide-ratio']: `${R.w}/${R.h}` }}
                  onClick={() => { setSlideIdx(i); setSelected([]) }}
                >
                  <SlideRenderer slide={s} width={R.w} height={R.h} scale={196 / R.w} />
                  <span className="num">{i + 1}</span>
                </div>
                <button className="btn btn--sm btn--ghost" style={{ position: 'absolute', top: 4, right: 4, padding: '0.1rem 0.45rem' }} onClick={() => deleteSlide(i)}>✕</button>
              </div>
            ))}
          </div>
          <div className="panel-head">图层</div>
          <div style={{ padding: '0.65rem', display: 'grid', gap: '0.35rem' }}>
            {[...(slide.elements || [])].sort((a, b) => (b.z ?? 0) - (a.z ?? 0)).map((el) => (
              <div
                key={el.id}
                className="card"
                style={{ padding: '0.45rem 0.7rem', display: 'flex', alignItems: 'center', gap: '0.55rem', cursor: 'pointer', borderColor: selected.includes(el.id) ? 'var(--accent)' : 'var(--line)' }}
                onClick={(e) => setSelected(e.shiftKey ? [...new Set([...selected, el.id])] : [el.id])}
              >
                <span className="fine">{el.type}</span>
                <span className="fine mono" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {(el.props?.text || el.props?.shape || el.props?.chartType || el.props?.icon || '').toString().slice(0, 14) || el.type}
                </span>
                <button className="btn btn--sm btn--ghost" title={el.locked ? '解锁' : '锁定'} onClick={(e) => { e.stopPropagation(); updateElements((els) => els.map((x) => (x.id === el.id ? { ...x, locked: !x.locked } : x))) }}>
                  {el.locked ? '🔒' : '🔓'}
                </button>
              </div>
            ))}
          </div>
        </aside>

        {/* 中：画布 */}
        <div className="editor-center">
          <div className="canvas-wrap" ref={canvasRef}>
            <SlideRenderer
              slide={slide}
              width={R.w}
              height={R.h}
              scale={zoom}
              interactive
              selectedIds={selected}
              onSelect={(el, e, handle) => {
                if (!el) { setSelected([]); return }
                onCanvasMouseDown(el, e, handle)
              }}
              showGuides={guides}
            />
          </div>
          <div className="thumb-strip">
            {project.slides.map((s, i) => (
              <div key={s.id} className={`slide-thumb${i === slideIdx ? ' active' : ''}`} style={{ ['--slide-ratio']: `${R.w}/${R.h}` }} onClick={() => { setSlideIdx(i); setSelected([]) }}>
                <SlideRenderer slide={s} width={R.w} height={R.h} scale={148 / R.w} />
                <span className="num">{i + 1}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 右：属性 / AI 设计 / 协作 / 备注 */}
        <aside className="editor-right">
          <div className="toolbar" style={{ background: 'transparent', borderBottom: '1px solid var(--line)' }}>
            {[['props', '属性'], ['design', 'AI 设计'], ['collab', '协作'], ['notes', '备注']].map(([k, l]) => (
              <button key={k} className={`btn btn--sm ${rightTab === k ? 'btn--primary' : 'btn--ghost'}`} onClick={() => setRightTab(k)}>{l}</button>
            ))}
          </div>

          {rightTab === 'props' && (
            <div className="panel-body" style={{ display: 'grid', gap: '1.15rem' }}>
              {selEls.length === 0 ? (
                <>
                  <div className="field">
                    <label>页面标题</label>
                    <input className="input" value={slide.title || ''} onChange={(e) => updateSlide({ title: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>页面背景色</label>
                    <input className="input" type="color" value={slide.background?.color || '#ffffff'} onChange={(e) => updateSlide({ background: { type: 'color', color: e.target.value } })} />
                  </div>
                  <div className="field">
                    <label>页面转场</label>
                    <select className="select" value={slide.transition || 'fade'} onChange={(e) => updateSlide({ transition: e.target.value })}>
                      <option value="fade">淡入淡出</option>
                      <option value="slide">平移</option>
                      <option value="cut">直接切换</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>演讲者备注</label>
                    <textarea className="textarea" value={slide.notes || ''} onChange={(e) => updateSlide({ notes: e.target.value })} placeholder="仅演讲者可见" />
                  </div>
                  <div className="field">
                    <label>配色主题</label>
                    <select className="select" value={project.paletteId} onChange={(e) => {
                      const pal = getPalette(e.target.value)
                      commit((p) => ({
                        ...p,
                        paletteId: e.target.value,
                        themeBg: pal.bg,
                        slides: p.slides.map((s) => ({ ...s, background: { type: 'color', color: pal.bg } }))
                      }), '切换配色主题')
                      toast('已统一应用配色')
                    }}>
                      {PALETTES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div className="fine">已选中 {selEls.length} 个元素{selEls[0]?.groupId ? '（组合）' : ''}</div>
                  {selEls[0]?.type === 'text' && (
                    <>
                      <div className="field">
                        <label>文字内容</label>
                        <textarea className="textarea" value={selEls[0].props.text || ''} onChange={(e) => updateSelectedProps({ text: e.target.value })} />
                      </div>
                      <div className="field">
                        <label>字号</label>
                        <input className="input tnum" type="number" value={selEls[0].props.size || 20} onChange={(e) => updateSelectedProps({ size: +e.target.value })} />
                      </div>
                      <div className="field">
                        <label>字重</label>
                        <select className="select" value={selEls[0].props.weight || 400} onChange={(e) => updateSelectedProps({ weight: +e.target.value })}>
                          {[300, 400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
                        </select>
                      </div>
                      <div className="field">
                        <label>对齐</label>
                        <select className="select" value={selEls[0].props.align || 'left'} onChange={(e) => updateSelectedProps({ align: e.target.value })}>
                          <option value="left">左对齐</option><option value="center">居中</option><option value="right">右对齐</option>
                        </select>
                      </div>
                    </>
                  )}
                  {selEls[0]?.type === 'shape' && (
                    <div className="field">
                      <label>填充色</label>
                      <input className="input" type="color" value={selEls[0].props.fill || '#8FC7FF'} onChange={(e) => updateSelectedProps({ fill: e.target.value })} />
                    </div>
                  )}
                  {selEls[0]?.type === 'chart' && (
                    <div className="field">
                      <label>图表类型</label>
                      <select className="select" value={selEls[0].props.chartType} onChange={(e) => updateSelectedProps({ chartType: e.target.value })}>
                        <option value="bar">柱状图</option><option value="line">折线图</option><option value="pie">饼图</option>
                      </select>
                    </div>
                  )}
                  {selEls[0]?.type === 'formula' && (
                    <div className="field">
                      <label>LaTeX 公式</label>
                      <textarea className="textarea mono" value={selEls[0].props.latex || ''} onChange={(e) => updateSelectedProps({ latex: e.target.value })} />
                    </div>
                  )}
                  <div className="grid-2" style={{ gap: '0.55rem' }}>
                    {['color', 'size'].map((k) => null)}
                    <div className="field">
                      <label>颜色（吸管可用）</label>
                      <input className="input" type="color" value={selEls[0]?.props?.color || selEls[0]?.props?.fill || '#8FC7FF'} onChange={(e) => updateSelectedProps(selEls[0]?.type === 'text' ? { color: e.target.value } : { fill: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>旋转 (°)</label>
                      <input className="input tnum" type="number" value={selEls[0]?.rotation || 0} onChange={(e) => updateSelectedFrame({ rotation: +e.target.value })} />
                    </div>
                    <div className="field">
                      <label>宽</label>
                      <input className="input tnum" type="number" value={selEls[0]?.w || 0} onChange={(e) => updateSelectedFrame({ w: +e.target.value })} />
                    </div>
                    <div className="field">
                      <label>高</label>
                      <input className="input tnum" type="number" value={selEls[0]?.h || 0} onChange={(e) => updateSelectedFrame({ h: +e.target.value })} />
                    </div>
                  </div>
                  <div>
                    <div className="fine" style={{ marginBottom: '0.45rem' }}>对齐工具</div>
                    <div className="chip-row">
                      {[['left', '左'], ['hcenter', '水平中'], ['right', '右'], ['top', '顶'], ['vcenter', '垂直中'], ['bottom', '底']].map(([k, l]) => (
                        <button key={k} className="chip" onClick={() => align(k)}>{l}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="fine" style={{ marginBottom: '0.45rem' }}>图标库（插入到选中元素位置）</div>
                    <div className="chip-row">
                      {ICONS.map((ic) => (
                        <button key={ic.id} className="chip" onClick={() => addElement({ type: 'icon', x: selEls[0]?.x ?? 200, y: selEls[0]?.y ?? 200, w: 96, h: 96, props: { icon: ic.id, iconPath: ic.path, color: getPalette(project.paletteId).accent } })}>{ic.label}</button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {rightTab === 'design' && (
            <div className="panel-body" style={{ display: 'grid', gap: '1rem' }}>
              <div className="wrap-row">
                <button className="btn btn--sm btn--primary" onClick={() => runDesign('beautify')}>✦ 一键美化</button>
                <button className="btn btn--sm" onClick={() => runDesign('polish')}>自动优化文字</button>
                <button className="btn btn--sm" onClick={() => runDesign('suggest')}>设计建议</button>
              </div>
              {!isAiReady() && <p className="fine">⚠ AI 文字/建议功能需在「设置」中配置你自己的 API 密钥；美化方案与配色统一等本地能力无需密钥。</p>}
              {designOpts.length > 0 && (
                <>
                  <div className="fine">多个设计方案，点击应用：</div>
                  {designOpts.map((v) => (
                    <button key={v.name} className="card hoverable" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => applyDesign(v)}>
                      <strong>{v.name}</strong>
                      <div className="fine">强调色 {v.accent} · 标题缩放 ×{v.titleScale}</div>
                    </button>
                  ))}
                </>
              )}
              <div className="field">
                <label>自动统一字体</label>
                <select className="select" onChange={(e) => {
                  const font = e.target.value
                  if (!font) return
                  updateElements((els) => els.map((el) => (el.type === 'text' ? { ...el, props: { ...el.props, font } } : el)))
                  toast('已统一页面字体')
                }}>
                  <option value="">选择字体…</option>
                  <option value="display">标题体（Sora）</option>
                  <option value="body">正文体（Manrope）</option>
                  <option value="serif">衬线体</option>
                  <option value="mono">等宽体</option>
                </select>
              </div>
              <div className="field">
                <label>自动生成商业图表</label>
                <select className="select" onChange={(e) => {
                  const kind = e.target.value
                  if (!kind) return
                  addElement({ type: 'chart', x: 220, y: 180, w: 760, h: 420, props: { chartType: kind, title: '商业图表', data: SAMPLE_CHARTS[kind === 'pie' ? 'pie' : kind], palette: ['#8FC7FF', '#7FD6BD', '#F0B429'] } })
                }}>
                  <option value="">选择图表类型…</option>
                  <option value="bar">柱状图</option>
                  <option value="line">折线图</option>
                  <option value="pie">饼图</option>
                </select>
              </div>
            </div>
          )}

          {rightTab === 'collab' && (
            <div className="panel-body" style={{ display: 'grid', gap: '1rem' }}>
              <span className="badge warn"><span className="dot" />演示模式 · 未接入后端</span>
              <p className="fine">团队协作需要服务端权限验证（邀请、权限、评论同步、修改记录）。当前为纯前端版本，以下为界面预览，写操作已被拒绝执行，不会伪装授权。</p>
              <div>
                <div className="fine">协作成员</div>
                {team.members.map((m) => (
                  <div key={m.id} className="spread" style={{ padding: '0.45rem 0', borderBottom: '1px solid var(--line)' }}>
                    <span style={{ fontSize: '0.9rem' }}>{m.name}</span>
                    <span className="badge off">{m.role === 'owner' ? '所有者' : m.role === 'editor' ? '可编辑' : '只读'}</span>
                  </div>
                ))}
              </div>
              <div className="wrap-row">
                <button className="btn btn--sm" onClick={async () => {
                  const r = await (await import('../lib/store')).teamAction(id, 'invite', {})
                  toast(r.error, 'error')
                }}>邀请成员</button>
                <button className="btn btn--sm" onClick={async () => {
                  const r = await (await import('../lib/store')).teamAction(id, 'share', { role: 'editor' })
                  toast(r.error, 'error')
                }}>分享编辑权限</button>
                <button className="btn btn--sm" onClick={async () => {
                  const r = await (await import('../lib/store')).teamAction(id, 'share', { role: 'viewer' })
                  toast(r.error, 'error')
                }}>只读权限</button>
              </div>
              <div className="field">
                <label>本地评论（演示）</label>
                <input className="input" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="添加评论…" />
                <button className="btn btn--sm" style={{ marginTop: '0.55rem' }} onClick={() => {
                  if (!comment.trim()) return
                  addLocalComment(id, comment.trim())
                  setTeam(getTeam(id))
                  setComment('')
                  toast('评论已保存到本地（未同步，需后端）')
                }}>发表评论</button>
              </div>
              <div>
                <div className="fine">修改记录（来自版本历史）</div>
                {(project.versions || []).slice(-5).reverse().map((v) => (
                  <div key={v.id} className="fine" style={{ padding: '0.35rem 0', borderBottom: '1px solid var(--line)' }}>
                    <span className="tnum">{new Date(v.at).toLocaleString()}</span> · {v.note} · {v.diff}
                  </div>
                ))}
              </div>
            </div>
          )}

          {rightTab === 'notes' && (
            <div className="panel-body">
              <div className="field">
                <label>演讲者备注（第 {slideIdx + 1} 页）</label>
                <textarea className="textarea" style={{ minHeight: 260 }} value={slide.notes || ''} onChange={(e) => updateSlide({ notes: e.target.value })} placeholder="演示时仅你可见，可配合演讲者视图使用" />
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
