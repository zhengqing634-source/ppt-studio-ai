/**
 * ai — AI 能力封装（共享配置 + 用户自带密钥）
 * ---------------------------------------------------------------
 * 调用优先级：用户自备密钥（设置页）→ 站点共享配置（aiSharedConfig）
 * 共享模式推荐走服务端代理（serverless/ai-proxy.worker.js），密钥不进前端。
 * 严格提示词：引用与数据只能来自给定素材，禁止编造来源。
 */
import { getSettings, logAiCall } from './store'
import { SHARED_AI, sharedAiReady } from './aiSharedConfig'

/** 生效中的 AI 配置（null = 未配置） */
export function getAiConfig() {
  const ai = getSettings().ai
  if (ai.enabled && ai.endpoint && ai.apiKey) return { ...ai, mode: 'byok' }
  if (SHARED_AI.proxyUrl) return { model: SHARED_AI.model, proxyUrl: SHARED_AI.proxyUrl, mode: 'shared-proxy' }
  if (SHARED_AI.endpoint && SHARED_AI.apiKey) return { ...SHARED_AI, mode: 'shared-direct' }
  return null
}

export function isAiReady() {
  return getAiConfig() !== null
}

export function isSharedAi() {
  const cfg = getAiConfig()
  return !!cfg && cfg.mode !== 'byok'
}

export async function chat(messages, { json = false, temperature = 0.6, maxTokens = 2000 } = {}) {
  const cfg = getAiConfig()
  if (!cfg) {
    const err = new Error('AI 未配置：请在「设置」中填写 API 地址与密钥，或由站点管理员配置共享 AI')
    err.code = 'no-config'
    throw err
  }
  const body = {
    model: cfg.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    ...(json ? { response_format: { type: 'json_object' } } : {})
  }

  let url
  const headers = { 'content-type': 'application/json' }
  if (cfg.proxyUrl) {
    // 共享代理模式：密钥保存在代理端环境变量，前端零泄漏
    url = cfg.proxyUrl.replace(/\/+$/, '') + '/api/chat'
  } else {
    const base = cfg.endpoint.replace(/\/+$/, '')
    url = base.endsWith('/chat/completions') ? base : `${base}/v1/chat/completions`
    headers.authorization = `Bearer ${cfg.apiKey}`
  }

  let res
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    })
  } catch (e) {
    logAiCall('chat', false, `网络错误: ${e.message}`)
    throw new Error(`无法连接 AI 接口：${e.message}`)
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    logAiCall('chat', false, `HTTP ${res.status} ${text.slice(0, 120)}`)
    throw new Error(`AI 接口返回 HTTP ${res.status}：${text.slice(0, 200)}`)
  }
  const data = await res.json()
  const content = data?.choices?.[0]?.message?.content ?? ''
  logAiCall('chat', true, `model=${cfg.model} mode=${cfg.mode} tokens=${data?.usage?.total_tokens || '?'}`)
  return content
}

export async function chatJson(messages, opts = {}) {
  const raw = await chat(messages, { ...opts, json: true })
  try {
    return JSON.parse(raw)
  } catch {
    const m = raw.match(/\{[\s\S]*\}/)
    if (m) return JSON.parse(m[0])
    throw new Error('AI 返回的不是合法 JSON，请重试')
  }
}

/* ---------------- 面向业务的 AI 任务 ---------------- */

const SOURCE_RULE = `【硬性规则】
1. 只能使用【素材】中出现的事实、数据与来源；不得编造、臆测任何数据、引用或来源。
2. 若素材中没有所需信息，返回时必须在该条内容标注「素材不足，需人工补充」。
3. 引用必须原样保留素材中的来源名称、链接与日期。
4. 输出简体中文，符合商业演示文稿风格，简洁有力。
5. 每页必须有实际内容：完整句子、具体要点，禁止空白页、禁止只写标题不写正文。`

/** 生成完整演示大纲与逐页内容（真实内容，不留空白） */
export async function aiOutline(topic, materialText, { pageCount = 8, style = 'business' } = {}) {
  return chatJson([
    { role: 'system', content: `你是演示文稿内容专家，负责撰写逐页完整文案。${SOURCE_RULE}` },
    {
      role: 'user',
      content: `主题：${topic}\n目标页数：${pageCount}\n风格：${style}\n\n【素材】\n${materialText.slice(0, 12000) || '（无附加素材：请围绕主题撰写通用但具体的分析框架文案，不引用任何具体数据）'}\n\n请输出 JSON：{"slides":[{"layout":"cover|section|bullets|twoColumn|data|quote|imageFocus|closing","title":"页面标题","subtitle":"副标题","bullets":["完整要点句子1（15-40字）","完整要点句子2","完整要点句子3"],"col1":"左栏正文","col2":"右栏正文","quote":"引语","author":"出处","note":"演讲者备注（50-120字，可口播的完整讲稿）"}]}\n\n要求：每页 bullets 为 2-5 条完整句子；封面/章节/结尾页也要写好 subtitle 或引语，不许空。`}
  ])
}

/** 逐页内容生成/优化 */
export async function aiSlideContent(slideTitle, materialText) {
  return chatJson([
    { role: 'system', content: `你是演示文稿文案专家。${SOURCE_RULE}` },
    { role: 'user', content: `页面标题：${slideTitle}\n\n【素材】\n${materialText.slice(0, 8000)}\n\n输出 JSON：{"title":"优化后的标题","bullets":["完整要点1","完整要点2","完整要点3"],"note":"演讲者备注"}` }
  ])
}

/** 文案优化（一键美化文字） */
export async function aiPolishText(text, tone = 'professional') {
  return chat([
    { role: 'system', content: `你是商务文案编辑。${SOURCE_RULE}` },
    { role: 'user', content: `语气：${tone}\n\n请优化以下演示文稿文案，保持事实不变，压缩冗余，输出优化后的文本：\n${text}` }
  ], { temperature: 0.4 })
}

/** 深度研究综合（仅基于检索到的来源） */
export async function aiResearchSynthesis(topic, sources) {
  const material = sources
    .map((s, i) => `[来源 ${i + 1}] ${s.title}\n链接: ${s.url}\n日期: ${s.date || '未知'}\n摘要: ${(s.snippet || '').slice(0, 600)}`)
    .join('\n\n')
  return chatJson([
    { role: 'system', content: `你是研究报告分析师。${SOURCE_RULE}\n额外要求：每个要点后用 [来源 N] 标注出处；对不同来源数据的差异要明确指出。` },
    { role: 'user', content: `研究主题：${topic}\n\n【素材（已检索的公开来源）】\n${material}\n\n输出 JSON：{"keyPoints":[{"text":"...","sourceIds":[1,2]}],"comparison":[{"aspect":"...","views":"..."}],"gaps":["素材中缺失、需人工补充的信息"]}` }
  ])
}

/** 设计建议 */
export async function aiDesignSuggestions(title, text) {
  return chatJson([
    { role: 'system', content: '你是演示文稿视觉设计顾问。只输出 JSON，不要输出其他内容。' },
    { role: 'user', content: `页面标题：${title}\n页面文字：${text}\n\n输出 JSON：{"layout":"bullets|twoColumn|data|quote","emphasis":"强调策略","colorAdvice":"配色建议（色名即可）","suggestions":["设计建议1","设计建议2","设计建议3"]}` }
  ])
}
