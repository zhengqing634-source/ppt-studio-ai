/**
 * exporters — PPTX 导出（pptxgenjs）、PDF 导出（浏览器打印通道）、批量 ZIP
 */
import { SLIDE_RATIOS } from './themes'

const EMU_PER_PT = 12700

function hex(color) {
  if (!color) return '1F2937'
  if (color.startsWith('#')) return color.slice(1).toUpperCase()
  return '1F2937'
}

/** 项目 → pptxgenjs 真实 .pptx 文件 */
export async function exportPptx(project, { onProgress } = {}) {
  const PptxGenJS = (await import('pptxgenjs')).default
  const ratio = SLIDE_RATIOS[project.ratio || '16:9']
  const pptx = new PptxGenJS()
  pptx.defineLayout({ name: 'CUSTOM', width: ratio.w / 96, height: ratio.h / 96 })
  pptx.layout = 'CUSTOM'
  pptx.author = 'PPT Studio AI'
  pptx.title = project.name

  const scaleX = ratio.w / 1280
  const scaleY = ratio.h / 720

  project.slides.forEach((slide, idx) => {
    onProgress?.(`导出 PPTX 第 ${idx + 1}/${project.slides.length} 页`)
    const s = pptx.addSlide()
    const bg = slide.background?.color || project.themeBg || '#FFFFFF'
    s.background = { color: hex(bg) }
    ;(slide.elements || []).forEach((el) => {
      const x = (el.x * scaleX) / 96
      const y = (el.y * scaleY) / 96
      const w = (el.w * scaleX) / 96
      const h = (el.h * scaleY) / 96
      if (el.type === 'text') {
        s.addText(el.props.text || '', {
          x, y, w, h,
          fontSize: (el.props.size || 20) * (scaleX + scaleY) / 2,
          bold: (el.props.weight || 400) >= 700,
          color: hex(el.props.color),
          align: el.props.align || 'left',
          fontFace: el.props.font === 'mono' ? 'Consolas' : el.props.font === 'serif' ? 'Georgia' : 'Arial',
          valign: 'top'
        })
      } else if (el.type === 'shape') {
        const shapeMap = { rect: 'rect', roundRect: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', arrow: 'rightArrow', star: 'star5', line: 'line', quote: 'rect' }
        s.addShape(pptx.ShapeType[shapeMap[el.props.shape] || 'rect'], {
          x, y, w, h,
          fill: { color: hex(el.props.fill), transparency: Math.round((1 - (el.props.opacity ?? 1)) * 100) },
          line: el.props.stroke && el.props.stroke !== 'transparent' ? { color: hex(el.props.stroke), width: el.props.strokeWidth || 1 } : { type: 'none' }
        })
      } else if (el.type === 'image' && el.props.src) {
        s.addImage({ data: el.props.src, x, y, w, h })
      } else if (el.type === 'chart') {
        const data = el.props.data || {}
        const chartTypeMap = { bar: pptx.ChartType.bar, line: pptx.ChartType.line, pie: pptx.ChartType.pie }
        try {
          s.addChart(chartTypeMap[el.props.chartType || 'bar'], (data.series || []).map((ser) => ({ name: ser.name, labels: data.labels || [], values: ser.values || [] })), { x, y, w, h })
        } catch {
          s.addText(`[图表 ${(data.series || []).map((z) => z.name).join('/')}]`, { x, y, w, h, fontSize: 12 })
        }
      } else if (el.type === 'table') {
        const rows = el.props.rows || [['表头', '表头'], ['内容', '内容']]
        s.addTable(rows.map((r) => r.map((c) => ({ text: String(c), options: { fontSize: 12 } }))), { x, y, w, h, border: { pt: 0.5, color: 'CCCCCC' } })
      } else if (el.type === 'formula') {
        s.addText(el.props.latex || '', { x, y, w, h, fontSize: 16, fontFace: 'Cambria Math' })
      } else if (el.type === 'icon') {
        s.addText(`[${el.props.icon || '图标'}]`, { x, y, w, h, fontSize: 14, color: hex(el.props.color), align: 'center' })
      }
    })
    if (slide.notes) s.addNotes(slide.notes)
  })

  onProgress?.('正在生成 .pptx 文件…')
  const blob = await pptx.write({ outputType: 'blob' })
  onProgress?.('PPTX 导出完成')
  return blob
}

/** PDF 导出：渲染幻灯片到打印页，走浏览器「另存为 PDF」通道（真实、无水印） */
export function exportPdfWindow(project) {
  const ratio = SLIDE_RATIOS[project.ratio || '16:9']
  const win = window.open('', '_blank')
  if (!win) return { ok: false, error: '浏览器拦截了打印窗口，请允许弹出窗口后重试' }
  const slidesHtml = project.slides.map((slide, idx) => {
    const els = (slide.elements || []).map((el) => {
      const base = `position:absolute;left:${(el.x / 1280) * 100}%;top:${(el.y / 720) * 100}%;width:${(el.w / 1280) * 100}%;height:${(el.h / 720) * 100}%;`
      if (el.type === 'text') {
        return `<div style="${base}font-size:${el.props.size || 20}px;font-weight:${el.props.weight || 400};color:${el.props.color || '#111'};text-align:${el.props.align || 'left'};line-height:1.5;white-space:pre-wrap;font-family:${el.props.font === 'mono' ? 'monospace' : el.props.font === 'serif' ? 'Georgia,serif' : 'inherit'}">${(el.props.text || '').replace(/</g, '&lt;')}</div>`
      }
      if (el.type === 'shape') {
        const radius = el.props.shape === 'ellipse' ? '50%' : el.props.shape === 'roundRect' ? `${el.props.radius || 12}px` : '0'
        return `<div style="${base}background:${el.props.fill || 'transparent'};border-radius:${radius};border:${el.props.stroke && el.props.stroke !== 'transparent' ? `${el.props.strokeWidth || 1}px solid ${el.props.stroke}` : 'none'};opacity:${el.props.opacity ?? 1}"></div>`
      }
      if (el.type === 'image' && el.props.src) {
        return `<img src="${el.props.src}" style="${base}object-fit:${el.props.fit || 'contain'};border-radius:${el.props.radius || 0}px">`
      }
      if (el.type === 'formula') {
        return `<div style="${base}font-family:'Cambria Math',serif;font-size:18px;color:#111">${(el.props.latex || '').replace(/</g, '&lt;')}</div>`
      }
      return ''
    }).join('')
    return `<div class="page"><div class="canvas" style="background:${slide.background?.color || project.themeBg || '#fff'}">${els}</div><div class="pn">${idx + 1}</div></div>`
  }).join('')

  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${project.name}</title>
  <style>
    @page { size: ${ratio.w}px ${ratio.h}px; margin: 0; }
    body { margin: 0; font-family: 'Manrope','Noto Sans SC',sans-serif; }
    .page { width: ${ratio.w}px; height: ${ratio.h}px; page-break-after: always; position: relative; overflow: hidden; }
    .canvas { position: absolute; inset: 0; }
    .pn { position: absolute; right: 14px; bottom: 10px; font-size: 11px; color: rgba(0,0,0,0.35); }
  </style></head><body>${slidesHtml}
  <script>window.onload = () => setTimeout(() => window.print(), 350)<\/script></body></html>`)
  win.document.close()
  return { ok: true }
}

/** 批量下载（ZIP） */
export async function exportZip(projects, { onProgress } = {}) {
  const JSZip = (await import('jszip')).default
  const zip = new JSZip()
  for (const p of projects) {
    onProgress?.(`打包：${p.name}`)
    zip.file(`${p.name.replace(/[\\/:*?"<>|]/g, '_')}.json`, JSON.stringify(p, null, 2))
    try {
      const blob = await exportPptx(p)
      zip.file(`${p.name.replace(/[\\/:*?"<>|]/g, '_')}.pptx`, blob)
    } catch { /* 单个失败继续 */ }
  }
  onProgress?.('正在压缩…')
  return zip.generateAsync({ type: 'blob' })
}

export function downloadBlob(blob, filename) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
