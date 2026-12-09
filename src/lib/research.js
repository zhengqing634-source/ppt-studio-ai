/**
 * research — Deep Research 深度研究（真实检索 · 不编造引用）
 * ---------------------------------------------------------------
 * 各 Provider 均为公开 API，返回真实标题/链接/日期；
 * 某数据源在当前网络不可用时如实标注「不可用」，不伪造结果。
 */

/** 单个来源条目：{ id, provider, title, url, date, snippet } */

async function fetchJson(url, timeoutMs = 12000) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(t)
  }
}

/* ---- Crossref：学术文献（真实 DOI / 期刊 / 日期） ---- */
async function crossref(topic) {
  const json = await fetchJson(`https://api.crossref.org/works?query=${encodeURIComponent(topic)}&rows=5&select=title,DOI,issued,container-title,author`)
  return (json.message?.items || []).map((it) => ({
    provider: 'Crossref 学术文献',
    title: (it.title || [''])[0],
    url: `https://doi.org/${it.DOI}`,
    date: it.issued?.['date-parts']?.[0]?.join('-') || '',
    snippet: `${(it['container-title'] || [''])[0]}${it.author?.[0]?.family ? ` · ${it.author[0].family} 等` : ''}`
  }))
}

/* ---- World Bank：公开宏观数据（真实指标/年份/数值） ---- */
async function worldBank(topic) {
  // 先按主题搜指标，再取中国最近数据
  const ind = await fetchJson(`https://api.worldbank.org/v2/indicator?format=json&per_page=8&q=${encodeURIComponent(topic)}`)
  const items = ind?.[1] || []
  const out = []
  for (const it of items.slice(0, 3)) {
    try {
      const data = await fetchJson(`https://api.worldbank.org/v2/country/CHN/indicator/${it.id}?format=json&per_page=5&date=2018:2024`)
      const rows = (data?.[1] || []).filter((r) => r.value != null)
      if (!rows.length) continue
      const latest = rows[0]
      out.push({
        provider: 'World Bank 公开数据',
        title: `${it.name}（${latest.country?.value || 'China'}）`,
        url: `https://data.worldbank.org/indicator/${it.id}`,
        date: `${latest.date} 年数据`,
        snippet: `最新值：${Number(latest.value).toLocaleString()}（指标 ${it.id}，来源 World Bank Open Data）`
      })
    } catch { /* 单指标失败跳过 */ }
  }
  return out
}

/* ---- Stack Exchange：技术问答 ---- */
async function stackExchange(topic) {
  const json = await fetchJson(`https://api.stackexchange.com/2.3/search?order=desc&sort=relevance&intitle=${encodeURIComponent(topic.slice(0, 60))}&site=stackoverflow&filter=withbody`)
  return (json.items || []).slice(0, 4).map((it) => ({
    provider: 'Stack Overflow',
    title: it.title,
    url: it.link,
    date: new Date((it.creation_date || 0) * 1000).toISOString().slice(0, 10),
    snippet: (it.body || '').replace(/<[^>]+>/g, ' ').slice(0, 280)
  }))
}

/* ---- GitHub：开源项目/代码（真实仓库） ---- */
async function github(topic) {
  const json = await fetchJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(topic)}&per_page=4&sort=stars`)
  return (json.items || []).map((it) => ({
    provider: 'GitHub 开源项目',
    title: `${it.full_name}（★ ${it.stargazers_count}）`,
    url: it.html_url,
    date: (it.pushed_at || '').slice(0, 10),
    snippet: it.description || ''
  }))
}

/* ---- Wikipedia（部分地区网络不可用时如实报错） ---- */
async function wikipedia(topic) {
  const json = await fetchJson(`https://zh.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&format=json&origin=*&srlimit=4`)
  return (json.query?.search || []).map((it) => ({
    provider: 'Wikipedia 公开资料',
    title: it.title,
    url: `https://zh.wikipedia.org/wiki/${encodeURIComponent(it.title)}`,
    date: (it.timestamp || '').slice(0, 10),
    snippet: (it.snippet || '').replace(/<[^>]+>/g, '')
  }))
}

/* ---- GDELT 新闻（部分网络不可用时如实报错） ---- */
async function gdelt(topic) {
  const json = await fetchJson(`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(topic)}&mode=artlist&maxrecords=5&format=json&sort=datedesc`)
  return (json.articles || []).map((it) => ({
    provider: 'GDELT 新闻监测',
    title: it.title,
    url: it.url,
    date: (it.seendate || '').slice(0, 8),
    snippet: it.domain || ''
  }))
}

export const PROVIDERS = [
  { id: 'crossref', label: '学术文献（Crossref）', run: crossref, category: '文献' },
  { id: 'worldbank', label: '公开数据（World Bank）', run: worldBank, category: '数据' },
  { id: 'github', label: '开源项目（GitHub）', run: github, category: '项目' },
  { id: 'stackexchange', label: '技术问答（Stack Overflow）', run: stackExchange, category: '资料' },
  { id: 'wikipedia', label: '百科资料（Wikipedia）', run: wikipedia, category: '资料' },
  { id: 'gdelt', label: '新闻（GDELT）', run: gdelt, category: '新闻' }
]

/**
 * 执行深度研究：并行尝试各数据源，逐源记录成功/失败（可核验）。
 * @returns {Promise<{sources: Array, providerStatus: Array, fetchedAt: string}>}
 */
export async function deepResearch(topic, { onProgress } = {}) {
  const providerStatus = []
  const sources = []
  let id = 0
  await Promise.all(
    PROVIDERS.map(async (p) => {
      onProgress?.(`正在检索：${p.label}`)
      try {
        const items = await p.run(topic)
        providerStatus.push({ id: p.id, label: p.label, ok: true, count: items.length })
        items.forEach((it) => sources.push({ id: ++id, ...it, fetchedAt: new Date().toISOString() }))
      } catch (err) {
        providerStatus.push({ id: p.id, label: p.label, ok: false, count: 0, error: String(err.message || err).slice(0, 120) })
      }
    })
  )
  onProgress?.(`检索完成，共 ${sources.length} 条可引用来源`)
  return { sources, providerStatus, fetchedAt: new Date().toISOString() }
}

/** 生成参考文献（GB/T 7714 简化格式，含访问日期） */
export function formatReferences(sources) {
  return sources.map((s, i) => ({
    n: i + 1,
    text: `${s.title}[EB/OL]. ${s.provider}, ${s.date || '日期不详'} [${new Date().toISOString().slice(0, 10)}]. ${s.url}`
  }))
}
