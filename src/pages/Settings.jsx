import React, { useRef, useState } from 'react'
import useTitle from '../hooks/useTitle'
import { getSettings, saveSettings, exportAllData, importAllData, listAiLogs } from '../lib/store'
import { isAiReady, chat } from '../lib/ai'
import { useUi } from '../components/Ui'

export default function Settings() {
  useTitle('设置｜PPT Studio AI')
  const { toast } = useUi()
  const [s, setS] = useState(getSettings())
  const [testState, setTestState] = useState(null)
  const fileRef = useRef(null)

  const patch = (patchObj) => {
    saveSettings(patchObj)
    setS(getSettings())
  }

  const testAi = async () => {
    setTestState('testing')
    try {
      const out = await chat([{ role: 'user', content: '回复两个字：正常' }], { maxTokens: 10 })
      setTestState(`ok:${out.slice(0, 20)}`)
      toast('AI 接口连通正常', 'ok')
    } catch (err) {
      setTestState(`err:${err.message}`)
      toast(err.message, 'error')
    }
  }

  return (
    <div className="page">
      <div className="container" style={{ padding: '2.6rem 0 4rem', maxWidth: 860 }}>
        <span className="eyebrow">SETTINGS</span>
        <h1 className="section-title">设置</h1>

        {/* AI 配置 */}
        <div className="card" style={{ marginTop: '1.5rem', display: 'grid', gap: '1.05rem' }}>
          <div className="spread">
            <strong>AI 接口配置（BYOK · 自带密钥）</strong>
            <span className={`badge ${isAiReady() ? 'ok' : 'off'}`}><span className="dot" />{isAiReady() ? '已配置' : '未配置'}</span>
          </div>
          <p className="fine">
            AI 生成、文字优化、研究综合等能力使用你自己提供的 OpenAI 兼容接口。
            密钥仅保存在本机浏览器 localStorage，本站不内置任何密钥、不转发任何请求到第三方服务器。
          </p>
          <div className="grid-2">
            <div className="field">
              <label>API 地址（OpenAI 兼容 base URL）</label>
              <input className="input mono" placeholder="https://api.openai.com/v1" value={s.ai.endpoint} onChange={(e) => patch({ ai: { ...s.ai, endpoint: e.target.value } })} />
            </div>
            <div className="field">
              <label>API 密钥</label>
              <input className="input mono" type="password" placeholder="sk-…" value={s.ai.apiKey} onChange={(e) => patch({ ai: { ...s.ai, apiKey: e.target.value } })} />
            </div>
            <div className="field">
              <label>模型名称</label>
              <input className="input mono" placeholder="gpt-4o-mini" value={s.ai.model} onChange={(e) => patch({ ai: { ...s.ai, model: e.target.value } })} />
            </div>
            <div className="field">
              <label>启用 AI</label>
              <div className={`switch ${s.ai.enabled ? 'on' : ''}`} onClick={() => patch({ ai: { ...s.ai, enabled: !s.ai.enabled } })} role="switch" aria-checked={s.ai.enabled} />
            </div>
          </div>
          <div className="wrap-row">
            <button className="btn btn--sm" onClick={testAi} disabled={!isAiReady()}>测试连通性</button>
            {testState?.startsWith('ok:') && <span className="badge ok">正常 · {testState.slice(3)}</span>}
            {testState?.startsWith('err:') && <span className="badge warn">{testState.slice(4).slice(0, 60)}</span>}
            {testState === 'testing' && <span className="spinner" />}
          </div>
          <div>
            <div className="fine">最近 AI 调用记录（本地）</div>
            <table className="table" style={{ marginTop: '0.45rem' }}>
              <tbody>
                {listAiLogs().slice(0, 5).map((l, i) => (
                  <tr key={i}>
                    <td className="tnum fine">{new Date(l.at).toLocaleString()}</td>
                    <td className="fine">{l.detail}</td>
                    <td><span className={`badge ${l.ok ? 'ok' : 'warn'}`}>{l.ok ? '成功' : '失败'}</span></td>
                  </tr>
                ))}
                {listAiLogs().length === 0 && <tr><td className="fine">暂无调用记录</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {/* 商业化配置（管理员） */}
        <div className="card" style={{ marginTop: '1.5rem', display: 'grid', gap: '1.05rem' }}>
          <div className="spread">
            <strong>商业化配置（管理员）</strong>
            <span className="badge warn">价格由管理员配置</span>
          </div>
          <p className="fine">修改各套餐价格与额度。支付系统未接入，此处仅影响展示与本地额度。</p>
          <table className="table">
            <thead><tr><th>套餐</th><th>价格 ¥/月</th><th>AI 次数</th><th>生成份数</th></tr></thead>
            <tbody>
              {Object.entries(s.pricing).map(([key, p]) => (
                <tr key={key}>
                  <td>{p.name}</td>
                  <td><input className="input tnum" style={{ width: 90 }} type="number" value={p.priceCny} onChange={(e) => patch({ pricing: { ...s.pricing, [key]: { ...p, priceCny: +e.target.value } } })} /></td>
                  <td><input className="input tnum" style={{ width: 90 }} type="number" value={p.aiCalls} onChange={(e) => patch({ pricing: { ...s.pricing, [key]: { ...p, aiCalls: +e.target.value } } })} /></td>
                  <td><input className="input tnum" style={{ width: 90 }} type="number" value={p.pptPerMonth} onChange={(e) => patch({ pricing: { ...s.pricing, [key]: { ...p, pptPerMonth: +e.target.value } } })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 数据管理 */}
        <div className="card" style={{ marginTop: '1.5rem', display: 'grid', gap: '1.05rem' }}>
          <strong>数据管理（浏览器本地）</strong>
          <p className="fine">项目、版本、设置全部保存在浏览器 localStorage。可整体导出备份或从备份恢复。</p>
          <div className="wrap-row">
            <button className="btn btn--sm" onClick={() => {
              const blob = new Blob([JSON.stringify(exportAllData())], { type: 'application/json' })
              const a = document.createElement('a')
              a.href = URL.createObjectURL(blob)
              a.download = `ppt-studio-backup-${new Date().toISOString().slice(0, 10)}.json`
              a.click()
              toast('备份已下载', 'ok')
            }}>导出全部数据</button>
            <button className="btn btn--sm" onClick={() => fileRef.current?.click()}>从备份恢复</button>
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={async (e) => {
              const f = e.target.files[0]; e.target.value = ''
              if (!f) return
              try {
                const json = JSON.parse(await f.text())
                const r = importAllData(json)
                toast(r.ok ? '恢复完成' : r.error, r.ok ? 'ok' : 'error')
              } catch (err) { toast('备份文件解析失败', 'error') }
            }} />
          </div>
        </div>

        {/* 团队/后端状态 */}
        <div className="card" style={{ marginTop: '1.5rem', display: 'grid', gap: '0.65rem' }}>
          <strong>服务端能力状态</strong>
          <div className="spread"><span className="muted">团队协作（邀请/权限/同步）</span><span className="badge warn">需后端 · 未接入</span></div>
          <div className="spread"><span className="muted">在线支付 / 订阅扣费</span><span className="badge warn">需后端 · 未接入</span></div>
          <div className="spread"><span className="muted">生成 / 编辑 / 导出 / 演示</span><span className="badge ok">本地可用</span></div>
        </div>
      </div>
    </div>
  )
}
