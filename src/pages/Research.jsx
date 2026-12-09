import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import useTitle from '../hooks/useTitle'
import { useUi } from '../components/Ui'
import { deepResearch, formatReferences, PROVIDERS } from '../lib/research'
import { aiResearchSynthesis, isAiReady } from '../lib/ai'

export default function Research() {
  useTitle('AI 深度研究｜PPT Studio AI')
  const nav = useNavigate()
  const { toast } = useUi()
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState([])
  const [result, setResult] = useState(null)
  const [synthesis, setSynthesis] = useState(null)
  const [customSources, setCustomSources] = useState([])
  const [customUrl, setCustomUrl] = useState('')
  const [customNote, setCustomNote] = useState('')

  const run = async () => {
    if (!topic.trim()) return toast('请输入研究主题', 'error')
    setBusy(true); setLog([]); setResult(null); setSynthesis(null)
    try {
      const res = await deepResearch(topic, { onProgress: (p) => setLog((l) => [...l, p]) })
      setResult(res)
      if (res.sources.length === 0) toast('未检索到可用来源（可能为网络限制），可手动添加来源', 'error')
      else toast(`检索完成：${res.sources.length} 条可引用来源`, 'ok')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const runSynthesis = async () => {
    const all = [...(result?.sources || []), ...customSources]
    if (!all.length) return toast('请先检索或添加来源', 'error')
    if (!isAiReady()) return toast('AI 综合分析需在「设置」中配置你的 API 密钥', 'error')
    setBusy(true)
    try {
      const s = await aiResearchSynthesis(topic, all)
      setSynthesis(s)
      toast('AI 综合完成（仅基于给定来源）', 'ok')
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  const addCustom = () => {
    if (!customUrl.trim()) return toast('请输入来源链接', 'error')
    setCustomSources((s) => [...s, {
      id: 9000 + s.length,
      provider: '手动添加',
      title: customNote || customUrl,
      url: customUrl,
      date: new Date().toISOString().slice(0, 10),
      snippet: customNote
    }])
    setCustomUrl(''); setCustomNote('')
    toast('已添加来源', 'ok')
  }

  const allSources = [...(result?.sources || []), ...customSources]
  const refs = formatReferences(allSources)

  return (
    <div className="page">
      <div className="container" style={{ padding: '2.6rem 0 4rem' }}>
        <span className="eyebrow">DEEP RESEARCH</span>
        <h1 className="section-title">AI 深度研究模式</h1>
        <p className="muted" style={{ maxWidth: '72ch' }}>
          根据主题自动检索真实公开资料：学术文献、公开数据、开源项目、技术问答、百科与新闻。
          整理可信来源、比较不同来源数据、生成参考文献，重要数据标注来源与日期。
          <strong>绝不编造引用、数据或来源</strong>——检索不到就如实说明。
        </p>

        <div className="card" style={{ marginTop: '1.75rem' }}>
          <div className="spread" style={{ alignItems: 'flex-end' }}>
            <div className="field" style={{ flex: 1 }}>
              <label>研究主题</label>
              <input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="例如：区块链技术在供应链金融中的应用" onKeyDown={(e) => e.key === 'Enter' && run()} />
            </div>
            <button className="btn btn--primary" onClick={run} disabled={busy}>{busy ? <><span className="spinner" /> 检索中…</> : '开始深度研究'}</button>
          </div>
          <div className="chip-row" style={{ marginTop: '0.95rem' }}>
            {PROVIDERS.map((p) => <span key={p.id} className="chip">{p.category} · {p.label}</span>)}
          </div>
          {log.length > 0 && (
            <div className="task-log" style={{ marginTop: '1.05rem' }}>
              {log.map((l, i) => <div key={i} className={`step ${i === log.length - 1 && busy ? 'active' : 'done'}`}>{i === log.length - 1 && busy ? <span className="spin" /> : '✓'}<span>{l}</span></div>)}
            </div>
          )}
        </div>

        {result && (
          <>
            {/* 数据源状态 */}
            <div className="card" style={{ marginTop: '1.5rem' }}>
              <strong>检索过程与数据源状态</strong>
              <div className="grid-3" style={{ marginTop: '0.95rem' }}>
                {result.providerStatus.map((z) => (
                  <div key={z.id} className="panel" style={{ padding: '0.85rem 1.05rem' }}>
                    <div className="spread">
                      <span style={{ fontSize: '0.88rem' }}>{z.label}</span>
                      <span className={`badge ${z.ok ? 'ok' : 'warn'}`}>{z.ok ? `${z.count} 条` : '不可用'}</span>
                    </div>
                    {z.error && <div className="fine" style={{ color: 'var(--warn)' }}>{z.error}</div>}
                  </div>
                ))}
              </div>
              <p className="fine" style={{ marginTop: '0.85rem' }}>
                检索时间：<span className="tnum">{new Date(result.fetchedAt).toLocaleString()}</span>
                · 不可用的数据源如实标注，不以虚构结果填充。
              </p>
            </div>

            {/* 来源预览 */}
            <div className="card" style={{ marginTop: '1.5rem' }}>
              <div className="spread">
                <strong>来源预览（可核验 · {allSources.length} 条）</strong>
                <button className="btn btn--sm" onClick={runSynthesis} disabled={busy}>AI 综合分析（基于来源）</button>
              </div>
              <div style={{ display: 'grid', gap: '0.75rem', marginTop: '1rem' }}>
                {allSources.map((s, i) => (
                  <div key={s.id} className="panel" style={{ padding: '0.95rem 1.15rem' }}>
                    <div className="spread">
                      <a href={s.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>[{i + 1}] {s.title} ↗</a>
                      <span className="badge off">{s.provider}</span>
                    </div>
                    <div className="fine tnum">日期：{s.date || '不详'} · 来源链接：{s.url}</div>
                    {s.snippet && <div className="fine" style={{ marginTop: '0.35rem' }}>{s.snippet}</div>}
                  </div>
                ))}
              </div>
            </div>

            {/* AI 综合 */}
            {synthesis && (
              <div className="card" style={{ marginTop: '1.5rem' }}>
                <strong>AI 综合分析（仅基于给定来源，标注 [来源 N]）</strong>
                <div style={{ display: 'grid', gap: '0.65rem', marginTop: '1rem' }}>
                  {(synthesis.keyPoints || []).map((k, i) => (
                    <div key={i} className="panel" style={{ padding: '0.85rem 1.05rem' }}>
                      <div>{k.text}</div>
                      <div className="fine">引用：{(k.sourceIds || []).map((n) => `[${n}]`).join(' ')}</div>
                    </div>
                  ))}
                  {(synthesis.comparison || []).length > 0 && (
                    <table className="table" style={{ marginTop: '0.5rem' }}>
                      <thead><tr><th>对比维度</th><th>不同来源观点</th></tr></thead>
                      <tbody>
                        {synthesis.comparison.map((c, i) => (
                          <tr key={i}><td>{c.aspect}</td><td>{c.views}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {(synthesis.gaps || []).length > 0 && (
                    <div className="panel" style={{ padding: '0.85rem 1.05rem', borderColor: 'rgba(240,180,41,0.4)' }}>
                      <strong style={{ fontSize: '0.88rem', color: 'var(--warn)' }}>素材不足，需人工补充：</strong>
                      <ul className="fine">{synthesis.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* 手动来源 */}
        <div className="card" style={{ marginTop: '1.5rem' }}>
          <strong>手动添加来源（补充检索不到的资料）</strong>
          <div className="grid-2" style={{ marginTop: '0.95rem' }}>
            <div className="field">
              <label>来源链接</label>
              <input className="input" value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} placeholder="https://…" />
            </div>
            <div className="field">
              <label>说明 / 摘要</label>
              <input className="input" value={customNote} onChange={(e) => setCustomNote(e.target.value)} placeholder="来源标题或要点" />
            </div>
          </div>
          <button className="btn btn--sm" style={{ marginTop: '0.85rem' }} onClick={addCustom}>＋ 添加</button>
        </div>

        {/* 参考文献 */}
        {refs.length > 0 && (
          <div className="card" style={{ marginTop: '1.5rem' }}>
            <div className="spread">
              <strong>参考文献（GB/T 7714 简化格式，含访问日期）</strong>
              <div className="wrap-row">
                <button className="btn btn--sm" onClick={() => {
                  downloadBlob(new Blob([refs.map((r) => `[${r.n}] ${r.text}`).join('\n')], { type: 'text/plain' }), '参考文献.txt')
                }}>下载参考文献</button>
                <button className="btn btn--sm btn--primary" onClick={() => nav('/workbench')}>用这些来源生成 PPT →</button>
              </div>
            </div>
            <ol className="fine" style={{ marginTop: '0.85rem', paddingLeft: '1.25rem', display: 'grid', gap: '0.35rem' }}>
              {refs.map((r) => <li key={r.n} style={{ wordBreak: 'break-all' }}>{r.text}</li>)}
            </ol>
          </div>
        )}
      </div>
    </div>
  )
}

function downloadBlob(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
