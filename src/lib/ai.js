/**
 * ai — BYOK（用户自带密钥）AI 能力封装
 * ---------------------------------------------------------------
 * - 调用用户配置的 OpenAI 兼容接口（endpoint / apiKey / model 由用户在设置页填写）
 * - 站点不内置、不存储、不转发任何平台凭据；密钥仅保存在用户本机 localStorage
 * - 严格提示词：引用与数据只能来自给定素材，禁止编造来源
 */
import { getSettings, logAiCall, quotaCheck, quotaConsume } from './store'

export function getAiConfig() {
  return getSettings().ai
}

export function isAiReady() {
  const ai = getAiConfig()
  return !!(ai.enabled && ai.endpoint && ai.apiKey)
}

export async function chat(messages, { json = false, temperature = 0.6, maxTokens = 2000 } = {}) {
  const ai = getAiConfig()
  if (!isAiReady()) {
    const err = new Error('AI 未配置：请在「设置」中填写 API 地址与密钥后使用（站点不内置任何密钥）')
    err.code = 'no-config'
    throw err
  }
  const quota = quotaCheck('aiCalls')
  if (!quota.ok) {
    const err = new Error(`本月 AI 调用额度已用尽（${quota.used}/${quota.limit}），请在「设置 · 商业化」中升级套餐`)
    err.code = 'quota'
    throw err
  }
  const base = ai.endpoint.replace(/\/+$/, '')
  const url = base.endsWith('/chat/completions') ? base : `${base}/v1/chat/completions`
  let res
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ai.apiKey}` },
      body: JSON.stringify({
        model: ai.model,
        messages,
        temperature,
        max_tokens: maxTokens,
        ...(json ? { response_format: { type: 'json_object' } } : {})
      })
    })
  } catch (e) {
    logAiCall('chat', false, `网络错误: ${e.message}`)
    throw new Error(`无法连接 AI 接口（${url}）：${e.message}`)
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    logAiCall('chat', false, `HTTP ${res.status} ${text.slice(0, 120)}`)
    throw new Error(`AI 接口返回 HTTP ${res.status}：${text.slice(0, 200)}`)
  }
  const data = await res.json()
  const content = data?.choices?.[0]?.message?.content ?? ''
  quotaConsume('aiCalls')
  logAiCall('chat', true, `model=${ai.model} tokens=${data?.usage?.total_tokens || '?'}`)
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
4. 输出简体中文，符合商业演示文稿风格，简洁有力。`

/** 生成大纲 */
export async function aiOutline(topic, materialText, { pageCount = 8, style = 'business' } = {}) {
  return chatJson([
    { role: 'system', content: `你是演示文稿大纲专家。${SOURCE_RULE}` },
    {
      role: 'user',
      content: `主题：${topic}\n目标页数：${pageCount}\n风格：${style}\n\n【素材】\n${materialText.slice(0, 12000) || '（无附加素材，仅可基于主题常识给出结构，不得引用任何具体数据）'}\n\n请输出 JSON：{"slides":[{"layout":"cover|section|bullets|twoColumn|data|quote|imageFocus|closing","title":"...","bullets":["..."],"note":"演讲者备注"}]}`
    }
  ])
}

/** 逐页内容生成/优化 */
export async function aiSlideContent(slideTitle, materialText) {
  return chatJson([
    { role: 'system', content: `你是演示文稿文案专家。${SOURCE_RULE}` },
    { role: 'user', content: `页面标题：${slideTitle}\n\n【素材】\n${materialText.slice(0, 8000)}\n\n输出 JSON：{"title":"优化后的标题","bullets":["要点1","要点2","要点3"],"note":"演讲者备注"}` }
  ])
}

/** 文案优化（一鍵美化文字） */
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
