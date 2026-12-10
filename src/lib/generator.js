/**
 * generator — 从需求/素材/研究生成整套幻灯片（逐页完整内容，不空白）
 * ---------------------------------------------------------------
 * 双通道：
 *   AI 通道：配置了 AI（共享/自备密钥）时调用 AI 生成逐页完整文案
 *   模板通道：无 AI 时用规则引擎生成结构化汇报内容（不编造数据，缺料如实标注）
 */
import { LAYOUTS, getPalette, getTemplate, SLIDE_RATIOS, SAMPLE_CHARTS } from './themes'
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

/** 内容兜底：任何页面都必须有实质文字 */
function fillIfBlank(ctx, layoutName, topic) {
  const hasText = (ctx.bullets && ctx.bullets.length) || ctx.col1 || ctx.quote || ctx.subtitle
  const isSpecial = ['cover', 'closing', 'data', 'imageFocus', 'section'].includes(layoutName)
  if (!hasText && !isSpecial) {
    ctx.bullets = [
      `围绕「${topic}」展开本节的核心要点。`,
      '结合素材与公开资料补充具体论据，避免空泛表述。',
      '给出可执行的建议与可衡量的验证方式。'
    ]
  }
  return ctx
}

/** 规则引擎大纲：完整结构化汇报内容（不编造数据） */
function heuristicOutline(topic, materialText, pageCount, research) {
  const t = (topic || '演示主题').slice(0, 40)
  const today = new Date().toLocaleDateString('zh-CN')
  const sentences = (materialText || '')
    .split(/[。！？\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12 && s.length < 80)

  const sections = []
  sections.push({
    layout: 'bullets',
    title: '背景与现状',
    bullets: [
      `本演示围绕「${t}」展开，梳理目标、现状与推进方法。`,
      '分析框架：先明确要解决的问题，再给出可执行的路径。',
      sentences[0] || '建议补充行业公开资料与最新数据，使论据更扎实。'
    ],
    note: `章节一：介绍主题背景。关键词：${t}。`
  })
  sections.push({
    layout: 'twoColumn',
    title: '核心问题与机遇',
    col1: `核心问题\n• 当前做法存在哪些瓶颈？\n• 目标与现状之间的差距在哪里？\n${sentences[1] ? `• ${sentences[1]}` : ''}`,
    col2: '关键机遇\n• 有哪些可复用的资源与经验？\n• 短期可见成效的切入点是什么？\n• 如何建立可持续的推进机制？',
    note: '对比问题与机遇，引导听众进入解决思路。'
  })
  sections.push({
    layout: 'bullets',
    title: '方法与实施框架',
    bullets: [
      '第一阶段：调研与对齐——明确范围、目标与成功标准。',
      '第二阶段：试点与验证——小步快跑，快速迭代出可复制的方案。',
      '第三阶段：推广与度量——建立指标体系，持续跟踪效果。'
    ],
    note: '三段式推进路径，每段给出明确产出物。'
  })

  if (research?.sources?.length) {
    sections.push({
      layout: 'bullets',
      title: '关键发现（来自公开来源）',
      bullets: research.sources.slice(0, 4).map((s) => `${s.title.slice(0, 42)}（${s.provider}，${s.date || '日期不详'}）`),
      note: '来源均为深度研究真实检索结果，可在参考文献页核验。'
    })
    sections.push({
      layout: 'data',
      title: '来源与数据对照',
      stats: (research.providerStatus || []).filter((z) => z.ok).slice(0, 4).map((z) => ({ value: String(z.count), label: z.label })),
      chartType: 'bar',
      chartTitle: '各来源检索条目数（真实统计）',
      chartData: {
        labels: (research.providerStatus || []).map((z) => z.label.split('（')[0]),
        series: [{ name: '条目数', values: (research.providerStatus || []).map((z) => z.count) }]
      },
      note: '数据来自本次深度研究的真实检索统计。'
    })
    sections.push({
      layout: 'bullets',
      title: '参考来源',
      bullets: research.sources.slice(0, 5).map((s, i) => `[${i + 1}] ${s.url}`),
      note: '引用仅来自实际检索结果，可逐条核验。'
    })
  }

  if (sentences.length) {
    sections.push({
      layout: 'bullets',
      title: '素材要点汇总',
      bullets: sentences.slice(0, 6).map((s) => `• ${s}`),
      note: '本页要点来自上传素材原文摘录。'
    })
  }

  sections.push({
    layout: 'data',
    title: '关键指标与推进节奏',
    stats: [
      { value: '目标', label: '要达成什么' },
      { value: '方法', label: '怎么达成' },
      { value: '度量', label: '如何验证' },
      { value: '节奏', label: '何时见效' }
    ],
    chartType: 'bar',
    chartTitle: '示例数据（请替换为真实数据后对外汇报）',
    chartData: SAMPLE_CHARTS.bar,
    note: '数据页：请替换为真实数据，示例值仅作版式演示。'
  })
  sections.push({
    layout: 'twoColumn',
    title: '风险与应对',
    col1: '主要风险\n• 需求变化导致方向偏移\n• 资源与排期不足\n• 数据与事实依据不充分',
    col2: '应对策略\n• 设立阶段目标，定期复盘校准\n• 优先保障关键路径资源\n• 用公开来源与素材充实论据',
    note: '风险预案页，强调可控可回退。'
  })
  sections.push({
    layout: 'bullets',
    title: '总结与行动建议',
    bullets: [
      `围绕「${t}」形成共识：目标清晰、路径可执行、结果可度量。`,
      '建议下一步：确定负责人与时间表，先跑通最小可行方案。',
      '把本框架与实际数据结合，即可直接用于正式汇报。'
    ],
    note: '收尾章节：给出明确的行动建议。'
  })

  // 组装：封面 + 目录 + 正文（裁剪/补齐到页数）+ 结尾
  const bodyMax = Math.max(1, pageCount - 3)
  let body = sections
  if (body.length > bodyMax) body = body.slice(0, bodyMax)
  while (body.length < bodyMax) {
    body = [
      ...body,
      {
        layout: 'bullets',
        title: `延伸思考 ${body.length + 1}`,
        bullets: [
          '把上述框架套用到一个具体场景，验证可执行性。',
          '记录试点中的问题与经验，形成可复用的清单。',
          '定期回顾指标，动态调整优先级。'
        ],
        note: '讨论引导页。'
      }
    ]
  }

  return [
    {
      layout: 'cover',
      title: topic,
      subtitle: '结构化汇报 · 基于素材与公开资料整理',
      footer: today,
      note: `开场：本次演示主题是${t}，共 ${pageCount} 页。`
    },
    {
      layout: 'bullets',
      title: '目录',
      bullets: body.map((s, i) => `${String(i + 1).padStart(2, '0')}  ${s.title}`),
      note: '全篇结构一览。'
    },
    ...body,
    {
      layout: 'closing',
      title: '谢谢观看',
      subtitle: `围绕「${t}」的讨论与建议 · 欢迎交流`,
      note: '致谢并进入问答环节。'
    }
  ]
}

/**
 * 主入口：生成完整项目（每页都有真实内容）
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
    step('AI 通道：逐页生成完整内容（引用仅限给定素材）')
    try {
      const material = [materialText, ...(research?.sources || []).map((s) => `[来源] ${s.title} | ${s.url} | ${s.date || ''} | ${s.snippet}`)].join('\n')
      const res = await aiOutline(topic, material, { pageCount, style })
      outline = (res.slides || []).map((o) => ({ ...o, note: o.note || '' }))
      step(`AI 内容完成：${outline.length} 页`)
    } catch (err) {
      step(`AI 调用失败（${err.message}），回退模板引擎`)
      outline = heuristicOutline(topic, materialText, pageCount, research)
    }
  } else {
    step('模板引擎：生成结构化汇报内容（未配置 AI，不生成虚构数据）')
    outline = heuristicOutline(topic, materialText, pageCount, research)
    step(`内容完成：${outline.length} 页`)
  }

  const palette = getPalette(template.palette)
  const slides = outline.map((o, i) => {
    step(`排版第 ${i + 1}/${outline.length} 页`)
    const layoutName = o.layout || 'bullets'
    const ctx = fillIfBlank({
      title: o.title || `${topic} · ${i + 1}`,
      subtitle: o.subtitle || (i === 0 ? `${style === 'business' ? '商业' : style === 'tech' ? '科技' : style === 'education' ? '教育' : ''}演示文稿` : ''),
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
    }, layoutName, topic)
    return buildSlide(layoutName, ctx, ratioDef, template, o.note || '')
  })

  step(`生成完成：${slides.length} 页 · ${template.name} · ${ratioDef.label} · 全部页面含完整内容`)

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
