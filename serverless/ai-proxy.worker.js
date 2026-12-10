/**
 * ai-proxy — Cloudflare Worker：AI 生成服务端代理
 * ============================================================
 * 作用：把 AI 密钥保存在服务端环境变量中，前端只调用本代理，
 *      访客点击「生成」直接获得 AI 生成能力，密钥零泄漏。
 *
 * 部署步骤（3 分钟，免费额度足够）：
 *   1. npm i -g wrangler && wrangler login
 *   2. wrangler deploy serverless/ai-proxy.worker.js --name ppt-ai-proxy
 *   3. wrangler secret put AI_API_KEY     ← 粘贴你的密钥（只进云端，不进代码）
 *   4. wrangler secret put AI_ENDPOINT    ← 如 https://api.openai.com/v1
 *   5. wrangler secret put AI_MODEL       ← 如 gpt-4o-mini（可选）
 *   6. 把得到的地址填入 src/lib/aiSharedConfig.js 的 proxyUrl
 *
 * ⚠️ 密钥永远不要写进本文件或任何前端代码：
 *    GitHub Pages 前端包人人可读，内置密钥会在数小时内被盗刷。
 *    管理密钥：wrangler secret put / Cloudflare 控制台，可随时轮换。
 */

const CORS_HEADERS = {
  'access-control-allow-origin': '*', // 如需收紧：改为你的站点域名
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'access-control-max-age': '86400'
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS })
    }
    if (request.method !== 'POST') {
      return json({ error: '仅支持 POST' }, 405)
    }

    const url = new URL(request.url)
    if (url.pathname !== '/api/chat') {
      return json({ error: '路径不存在' }, 404)
    }

    const endpoint = (env.AI_ENDPOINT || 'https://api.openai.com/v1').replace(/\/+$/, '')
    const target = endpoint.endsWith('/chat/completions') ? endpoint : `${endpoint}/v1/chat/completions`

    if (!env.AI_API_KEY) {
      return json({ error: '服务端未配置 AI_API_KEY，请联系管理员（wrangler secret put AI_API_KEY）' }, 500)
    }

    // 简单的每 IP 速率限制（防滥用；生产可换 Cloudflare Rate Limiting）
    const ip = request.headers.get('cf-connecting-ip') || 'unknown'
    if (!allow(ip)) {
      return json({ error: '请求过于频繁，请稍后再试' }, 429)
    }

    let body
    try {
      body = await request.text()
    } catch {
      return json({ error: '请求体读取失败' }, 400)
    }

    try {
      const upstream = await fetch(target, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${env.AI_API_KEY}`
        },
        body
      })
      const text = await upstream.text()
      return new Response(text, {
        status: upstream.status,
        headers: { ...CORS_HEADERS, 'content-type': 'application/json; charset=utf-8' }
      })
    } catch (err) {
      return json({ error: `AI 上游接口调用失败：${err.message}` }, 502)
    }
  }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS_HEADERS, 'content-type': 'application/json; charset=utf-8' }
  })
}

/* 极简内存限流：每 IP 每分钟 6 次（Worker 实例级，够用；要更严用 CF Rate Limiting） */
const hits = new Map()
function allow(ip) {
  const now = Date.now()
  const windowMs = 60_000
  const max = 6
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs)
  if (list.length >= max) {
    hits.set(ip, list)
    return false
  }
  list.push(now)
  hits.set(ip, list)
  if (hits.size > 10_000) hits.clear()
  return true
}
