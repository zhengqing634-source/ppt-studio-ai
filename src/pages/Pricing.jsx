import React, { useState } from 'react'
import useTitle from '../hooks/useTitle'
import { getSettings, saveSettings, quotaCheck } from '../lib/store'
import { useUi } from '../components/Ui'

export default function Pricing() {
  useTitle('商业化与套餐｜PPT Studio AI')
  const { toast } = useUi()
  const [settings, setSettings] = useState(getSettings())
  const plan = settings.pricing[settings.plan]

  const limits = [
    ['AI 调用额度（每月）', 'aiCalls'],
    ['文件存储额度', 'storageMb'],
    ['PPT 生成数量（每月）', 'pptPerMonth']
  ]

  return (
    <div className="page">
      <div className="container" style={{ padding: '2.6rem 0 4rem' }}>
        <span className="eyebrow">PLANS & BILLING</span>
        <h1 className="section-title">商业化与套餐</h1>
        <p className="muted" style={{ maxWidth: '72ch' }}>
          Free、Pro、Business 三级套餐，涵盖 AI 额度、存储、生成数量、模板与导出权限、团队协作能力。
          会员价格由管理员在「设置 · 商业化配置」中配置。
        </p>

        <div className="card" style={{ marginTop: '1.75rem', borderColor: 'rgba(240,180,41,0.45)' }}>
          <span className="badge warn"><span className="dot" />支付系统状态</span>
          <p className="muted" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
            在线支付通道<strong>尚未接入</strong>（当前版本无支付网关、无自动扣款）。套餐切换在本地生效用于功能演示；
            真实订阅与计费需要后端支付系统接入后开放，届时以实际状态为准。本页不会显示任何虚构的支付成功信息。
          </p>
        </div>

        <div className="grid-3" style={{ marginTop: '1.75rem' }}>
          {Object.entries(settings.pricing).map(([key, p]) => (
            <div key={key} className="card hoverable" style={{ display: 'grid', gap: '1.05rem', borderColor: settings.plan === key ? 'var(--accent)' : 'var(--line)' }}>
              <div className="spread">
                <strong style={{ fontSize: '1.15rem', fontFamily: 'var(--font-display)' }}>{p.name}</strong>
                {settings.plan === key && <span className="badge ok">当前套餐</span>}
              </div>
              <div>
                <span className="tnum" style={{ fontSize: '2.35rem', fontWeight: 800 }}>¥{p.priceCny}</span>
                <span className="fine"> / 月（管理员配置）</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'grid', gap: '0.42rem', fontSize: '0.9rem' }}>
                <li>AI 调用：{p.aiCalls} 次/月</li>
                <li>存储：{p.storageMb >= 1024 ? `${p.storageMb / 1024} GB` : `${p.storageMb} MB`}</li>
                <li>PPT 生成：{p.pptPerMonth} 份/月</li>
                <li>模板：{p.templates}</li>
                <li>导出：{p.export}</li>
                <li>团队协作：{p.collab ? '支持（需后端）' : '不支持'}</li>
              </ul>
              <button
                className={`btn ${settings.plan === key ? 'btn--ghost' : 'btn--primary'}`}
                onClick={() => {
                  if (settings.plan === key) return
                  saveSettings({ plan: key })
                  setSettings(getSettings())
                  toast(`已切换到 ${p.name}（本地生效；支付通道未接入，未发生真实扣费）`, 'ok')
                }}
              >
                {settings.plan === key ? '使用中' : '切换到此套餐'}
              </button>
            </div>
          ))}
        </div>

        <div className="card" style={{ marginTop: '1.75rem' }}>
          <strong>本月用量</strong>
          <table className="table" style={{ marginTop: '0.85rem' }}>
            <thead><tr><th>额度项</th><th>已用 / 上限</th><th>状态</th></tr></thead>
            <tbody>
              {limits.map(([label, kind]) => {
                const q = quotaCheck(kind)
                return (
                  <tr key={kind}>
                    <td>{label}</td>
                    <td className="tnum">{q.used} / {kind === 'storageMb' ? `${q.limit} MB` : q.limit}</td>
                    <td><span className={`badge ${q.ok ? 'ok' : 'warn'}`}>{q.ok ? '正常' : '已达上限'}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="fine" style={{ marginTop: '0.85rem' }}>本地计数用于功能演示；精确计费与服务端额度校验需后端支持。</p>
        </div>
      </div>
    </div>
  )
}
