/**
 * generator — 从需求/素材/研究生成整套幻灯片
 * ---------------------------------------------------------------
 * 双通道：
 *   AI 通道：已配置 BYOK 时调用 AI 生成大纲与内容（引用仅来自素材）
 *   模板通道：无 AI 时用规则引擎生成结构化内容（不编造数据，缺料留「待补充」）
 */
import { LAYOUTS, getPalette, getTemplate, SLIDE_RATIOS, SAMPLE_CHARTS, FONTS } from './themes'
import { aiOutline, isAiReady } from './ai'
import { uid } from './store'

let elSeq = 0
function makeEl(type, layout, props, ratio) {
  const scaleX = ratio.w / 1280
  const scaleY = ratio.h / 720
  return {
    id: `el-${uid()}-${elSeq++}`,
    type,
    x: Math.round(layout.x * scaleX),
    y: Math.round(layout.y * scaleY),
    w: Math.round(layout.w * scaleX),
    h: Math.round(layout.h * scaleY),
    rotation: 0,
    locked: false,
    groupId: null,
    props
  }
}

function buildSlide(layoutName, ctx, ratio, template, notes = '') {
  const p = getPalette(template.palette)
  const els = (LAYOUTS[layoutName] || LAYOUTS.bullets)({ ...ctx, p }).map((l) => makeEl(l.type, l, l.props, ratio))
  return {
    id: `slide-${uid()}`,
    title: ctx.title || '',
    layout: layoutName,
    background: { type: 'color', color: p.bg },
    transition: 'fade',
    notes,
    elements: els
  }
}

/** 规则引擎大纲（无 AI 时可用；不编造具体数据） */
function heuristicOutline(topic, materialText, pageCount, research) {
  const slides = [
    { layout: 'cover', title: topic, subtitle: '基于公开素材整理 · PPT Studio AI 生成', footer: new Date().toLocaleDateString('zh-CN') }
  ]
  const hasMaterial = materialText && materialText.trim().length > 100
  slides.push({ layout: 'section', title: '研究背景', bullets: ['主题范围与目标', hasMaterial ? '素材来源概览' : '素材不足，需人工补充'] })
  if (research?.sources?.length) {
    slides.push({
      layout: 'bullets',
      title: '关键发现（来自公开来源）',
      bullets: research.sources.slice(0, 4).map((s) => `${s.title.slice(0, 40)}（${s.provider}，${s.date || '日期不详'}）`)
    })
  }
  // 从素材抽取关键句（真实抽取，不生成新事实）
  const sentences = (materialText || '').split(/[。！？\n]/).map((s) => s.trim()).filter((s) => s.length > 12 && s.length < 80)
  const chunks = Math.max(1, Math.min(pageCount - 3, 3))
  for (let i = 0; i < chunks; i++) {
    const part = sentences.slice(i * 3, i * 3 + 3)
    slides.push({
      layout: i % 2 ? 'twoColumn' : 'bullets',
      title: `要点整理 ${i + 1}`,
      bullets: part.length ? part : ['素材不足，需人工补充'],
      col1: part.slice(0, 2).join('\n\n') || '素材不足，需人工补充',
      col2: part.slice(2).join('\n\n') || ''
    })
  }
  if (research?.sources?.length) {
    slides.push({
      layout: 'data',
      title: '来源与数据对照',
      stats: research.providerStatus?.filter((z) => z.ok).slice(0, 3).map((z) => ({ value: String(z.count), label: z.label })) || [],
      chartType: 'bar',
      chartTitle: '检索来源条目数',
      chartData: {
        labels: (research.providerStatus || []).map((z) => z.label.split('（')[0]),
        series: [{ name: '条目数', values: (research.providerStatus || []).map((z) => z.count) }]
      }
    })
    slides.push({ layout: 'bullets', title: '参考来源', bullets: research.sources.slice(0, 5).map((s, i) => `[${i + 1}] ${s.url}`) })
  }
  slides.push({ layout: 'closing', title: '谢谢观看', subtitle: '内容仅基于给定素材整理，请以原始来源为准' })
  while (slides.length > pageCount) slides.splice(slides.length - 2, 1)
  return slides
}

/**
 * 主入口：生成完整项目
 * @returns {Promise<{project: object, steps: string[], mode: 'ai'|'template'}>}
 */
export async function generateProject({
  topic, materialText = '', research = null, templateId = 'aurora',
  pageCount = 8, ratio = '16:9', style = 'business', images = []
}, { onStep } = {}) {
  const steps = []
  const step = (s) => { steps.push(s); onStep?.(s) }
  const template = getTemplate(templateId)
  const ratioDef = SLIDE_RATIOS[ratio] || SLIDE_RATIOS['16:9']
  const mode = isAiReady() ? 'ai' : 'template'

  step(`分析需求：${topic.slice(0, 40)}`)
  if (materialText) step(`载入素材：${materialText.length} 字符`)
  if (research?.sources?.length) step(`载入研究来源：${research.sources.length} 条`)

  let outline
  if (mode === 'ai') {
    step('AI 通道：生成大纲（引用仅限给定素材）')
    try {
      const material = [materialText, ...(research?.sources || []).map((s) => `[来源] ${s.title} | ${s.url} | ${s.date || ''} | ${s.snippet}`)].join('\n')
      const res = await aiOutline(topic, material, { pageCount, style })
      outline = res.slides || []
      step(`AI 大纲完成：${outline.length} 页`)
    } catch (err) {
      step(`AI 调用失败（${err.message}），回退模板引擎`)
      outline = heuristicOutline(topic, materialText, pageCount, research)
    }
  } else {
    step('模板引擎：生成结构化大纲（未配置 AI，不生成虚构内容）')
    outline = heuristicOutline(topic, materialText, pageCount, research)
    step(`大纲完成：${outline.length} 页`)
  }

  const palette = getPalette(template.palette)
  const slides = outline.map((o, i) => {
    step(`排版第 ${i + 1}/${outline.length} 页`)
    const ctx = {
      title: o.title || `${topic} · ${i + 1}`,
      subtitle: o.subtitle || (i === 0 ? style + '风格演示文稿' : ''),
      bullets: o.bullets || [],
      col1: o.col1 || (o.bullets || []).slice(0, 2).join('\n\n'),
      col2: o.col2 || (o.bullets || []).slice(2).join('\n\n'),
      stats: o.stats,
      chartType: o.chartType || (i % 3 === 0 ? 'bar' : 'line'),
      chartTitle: o.chartTitle || '数据示意',
      chartData: o.chartData || SAMPLE_CHARTS.bar,
      quote: o.quote, author: o.author,
      image: images[0]?.src, caption: o.caption || '',
      footer: o.footer
    }
    return buildSlide(o.layout || 'bullets', ctx, ratioDef, template, o.note || '')
  })

  step(`生成完成：${slides.length} 页 · ${template.name} · ${ratioDef.label}`)

  const project = {
    id: uid(),
    name: topic.slice(0, 40) || '未命名演示文稿',
    topic,
    folder: '默认',
    templateId: template.id,
    paletteId: template.palette,
    ratio,
    style,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    favorite: false,
    themeBg: palette.bg,
    slides,
    versions: [],
    research: research ? { sources: research.sources, providerStatus: research.providerStatus, fetchedAt: research.fetchedAt } : null
  }
  return { project, steps, mode }
}
