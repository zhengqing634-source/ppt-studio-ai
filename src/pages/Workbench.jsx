import React, { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import useTitle from '../hooks/useTitle'
import { TEMPLATES, DESIGN_STYLES, SLIDE_RATIOS } from '../lib/themes'
import { readFile, combineMaterials } from '../lib/importers'
import { generateProject } from '../lib/generator'
import { deepResearch, formatReferences } from '../lib/research'
import { saveProject, saveWithVersion, quotaCheck, quotaConsume } from '../lib/store'
import { isAiReady } from '../lib/ai'
import { useUi } from '../components/Ui'

const PPT_MODELS = [
  { id: 'builtin-template', label: '内置模板引擎（无需密钥）' },
  { id: 'gpt-4o-mini', label: 'GPT-4o mini（需在设置中配置）' },
  { id: 'gpt-4o', label: 'GPT-4o（需在设置中配置）' },
  { id: 'claude-sonnet', label: 'Claude Sonnet（兼容接口）' },
  { id: 'deepseek-chat', label: 'DeepSeek Chat（兼容接口）' }
]

export default function Workbench() {
  useTitle('智能 PPT 工作台｜PPT Studio AI')
  const nav = useNavigate()
  const { toast, setDialog } = useUi()
  const fileRef = useRef(null)

  const [topic, setTopic] = useState('')
  const [style, setStyle] = useState('business')
  const [templateId, setTemplateId] = useState('aurora')
  const [model, setModel] = useState('builtin-template')
  const [pageCount, setPageCount] = useState(8)
  const [ratio, setRatio] = useState('16:9')
  const [researchOn, setResearchOn] = useState(false)
  const [files, setFiles] = useState([]) // {name, status, result}
  const [importPpt, setImportPpt] = useState(false)
  const [logs, setLogs] = useState([])
  const [busy, setBusy] = useState(false)
  const [research, setResearch] = useState(null)

  const log = (text, kind = 'step') => setLogs((l) => [...l, { text, kind, at: Date.now() }])

  async function handleFiles(list) {
    const parsed = []
    for (const f of list) {
      setFiles((s) => [...s, { name: f.name, status: '解析中…' }])
      try {
        const r = await readFile(f, (p) => setFiles((s) => s.map((x) => (x.name === f.name ? { ...x, status: p } : x))))
        parsed.push(r)
        setFiles((s) => s.map((x) => (x.name === f.name ? { ...x, status: `✅ ${r.type} · ${(r.text || '').length} 字符`, result: r } : x)))
      } catch (err) {
        setFiles((s) => s.map((x) => (x.name === f.name ? { ...x, status: `❌ ${err.message}` } : x)))
      }
    }
    return parsed
  }

  async function handleGenerate() {
    if (!topic.trim()) return toast('请先输入制作需求（主题）', 'error')
    const quota = quotaCheck('pptCount')
    if (!quota.ok) return toast(`本月 PPT 生成额度已用尽（${quota.used}/${quota.limit}）`, 'error')
    setBusy(true)
    setLogs([])
    try {
      const parsed = files.map((f) => f.result).filter(Boolean)
      const combined = combineMaterials(parsed)
      if (parsed.length) log(`多文件组合分析：${combined.fileList.length} 个文件，共 ${combined.text.length} 字符`)

      let researchResult = research
      if (researchOn && !researchResult) {
        log('Deep Research：开始真实检索…')
        researchResult = await deepResearch(topic, { onProgress: (p) => log(p) })
        setResearch(researchResult)
        log(`检索完成：${researchResult.sources.length} 条可引用来源`)
        researchResult.providerStatus.filter((z) => !z.ok).forEach((z) => log(`⚠ ${z.label} 当前网络不可用（${z.error}）`, 'warn'))
      }

      log(`开始生成（${model === 'builtin-template' ? '模板引擎' : 'AI 模型 ' + model}）`)
      const { project, steps, mode } = await generateProject({
        topic,
        materialText: combined.text,
        research: researchResult,
        templateId,
        pageCount,
        ratio,
        style,
        images: combined.images
      }, { onStep: (s) => log(s) })

      if (researchResult) {
        project.references = formatReferences(researchResult.sources)
      }
      saveProject(project)
      saveWithVersion(project, '初始生成')
      quotaConsume('pptCount')
      log(`✅ 生成完成（${mode} 通道）：${project.slides.length} 页，已保存到文件中心`, 'done')
      toast(`生成完成：${project.slides.length} 页`, 'ok')
      setTimeout(() => nav(`/editor/${project.id}`), 600)
    } catch (err) {
      log(`❌ 生成失败：${err.message}`, 'error')
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="container" style={{ padding: '2.6rem 0 4rem' }}>        <div className="spread">
          <div>
            <span className="eyebrow">SMART WORKBENCH</span>
            <h1 className="section-title">智能 PPT 工作台</h1>
            <p className="muted" style={{ maxWidth: '62ch' }}>输入自然语言需求，上传参考素材，选择模板与参数，一键生成可编辑的演示文稿。</p>
          </div>
          <span className={`badge ${isAiReady() ? 'ok' : 'off'}`}>
            <span className="dot" />{isAiReady() ? 'AI 已配置' : 'AI 未配置 · 使用模板引擎'}
          </span>
        </div>

        <div className="grid-2" style={{ marginTop: '2rem', alignItems: 'start' }}>
          {/* 左：需求输入 */}
          <div style={{ display: 'grid', gap: '1.15rem' }}>
            <div className="card">
              <div className="field">
                <label>制作需求（自然语言）</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 150 }}
                  placeholder="例如：为一家区块链技术公司制作 10 页产品发布演示，重点展示 LIT 项目的技术架构、生态规划与里程碑，风格科技感，面向投资人。"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                />
              </div>
            </div>

            <div className="card">
              <div className="spread" style={{ marginBottom: '0.9rem' }}>
                <strong>素材上传</strong>
                <button className="btn btn--sm" onClick={() => fileRef.current?.click()}>＋ 添加文件</button>
              </div>
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                accept=".pdf,.docx,.pptx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp"
                onChange={async (e) => {
                  const list = [...e.target.files]
                  e.target.value = ''
                  await handleFiles(list)
                }}
              />
              <p className="fine">支持 PDF、DOCX、PPTX、TXT 与图片；支持多文件组合分析。文件在浏览器本地解析，不上传服务器。</p>
              {files.length > 0 && (
                <div className="task-log" style={{ marginTop: '0.85rem' }}>
                  {files.map((f) => (
                    <div className={`step ${f.status.startsWith('✅') ? 'done' : f.status.startsWith('❌') ? '' : 'active'}`} key={f.name}>
                      {f.status.startsWith('✅') ? '●' : f.status.startsWith('❌') ? '✕' : <span className="spin" />}
                      <span className="mono" style={{ fontSize: '0.8rem' }}>{f.name}</span>
                      <span className="fine">{f.status}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="switch-row">
                <div>
                  <strong style={{ fontSize: '0.92rem' }}>导入已有 PPT 并 AI 优化</strong>
                  <div className="fine">导入 PPTX 文字层，重新排版为新模板</div>
                </div>
                <div className={`switch ${importPpt ? 'on' : ''}`} onClick={() => setImportPpt(!importPpt)} role="switch" aria-checked={importPpt} />
              </div>
            </div>

            <div className="card">
              <div className="spread">
                <div>
                  <strong>AI 深度研究模式（Deep Research）</strong>
                  <div className="fine">真实检索学术文献、公开数据、新闻与开源资料，生成可核验参考文献</div>
                </div>
                <div className={`switch ${researchOn ? 'on' : ''}`} onClick={() => setResearchOn(!researchOn)} role="switch" aria-checked={researchOn} />
              </div>
              {research && (
                <div style={{ marginTop: '0.85rem' }}>
                  <div className="fine">已检索 {research.sources.length} 条来源：</div>
                  <div className="chip-row" style={{ marginTop: '0.45rem' }}>
                    {research.providerStatus.map((z) => (
                      <span key={z.id} className={`chip ${z.ok ? 'active' : ''}`}>{z.label} {z.ok ? `· ${z.count}` : '· 不可用'}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 右：参数 */}
          <div style={{ display: 'grid', gap: '1.15rem' }}>
            <div className="card">
              <strong>生成参数</strong>
              <div className="grid-2" style={{ marginTop: '1rem' }}>
                <div className="field">
                  <label>AI 模型</label>
                  <select className="select" value={model} onChange={(e) => setModel(e.target.value)}>
                    {PPT_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>页数</label>
                  <input className="input tnum" type="number" min={3} max={40} value={pageCount} onChange={(e) => setPageCount(Math.max(3, Math.min(40, +e.target.value || 8)))} />
                </div>
                <div className="field">
                  <label>演示比例</label>
                  <select className="select" value={ratio} onChange={(e) => setRatio(e.target.value)}>
                    {Object.entries(SLIDE_RATIOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>设计风格</label>
                  <select className="select" value={style} onChange={(e) => setStyle(e.target.value)}>
                    {DESIGN_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div className="card">
              <strong>模板</strong>
              <div className="grid-2" style={{ marginTop: '0.95rem' }}>
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    className="card hoverable"
                    style={{ textAlign: 'left', cursor: 'pointer', padding: '0.95rem 1.1rem', borderColor: templateId === t.id ? 'var(--accent)' : 'var(--line)', background: templateId === t.id ? 'rgba(143,199,255,0.08)' : 'var(--ink-900)' }}
                    onClick={() => setTemplateId(t.id)}
                  >
                    <strong style={{ fontSize: '0.92rem' }}>{t.name}</strong>
                    <div className="fine">{t.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <button className="btn btn--primary" style={{ padding: '0.95rem', fontSize: '1.02rem' }} disabled={busy} onClick={handleGenerate}>
              {busy ? <><span className="spinner" /> 正在生成…</> : '✦ 生成演示文稿'}
            </button>

            {logs.length > 0 && (
              <div className="card">
                <strong>任务状态</strong>
                <div className="task-log" style={{ marginTop: '0.85rem' }}>
                  {logs.map((l, i) => (
                    <div key={i} className={`step ${l.kind === 'done' ? 'done' : l.kind === 'error' ? '' : 'active'}`} style={l.kind === 'error' ? { color: 'var(--danger)' } : l.kind === 'warn' ? { color: 'var(--warn)' } : undefined}>
                      {l.kind === 'done' ? '✓' : l.kind === 'error' ? '✕' : i === logs.length - 1 && busy ? <span className="spin" /> : '·'}
                      <span>{l.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
