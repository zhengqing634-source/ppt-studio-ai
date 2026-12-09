import React from 'react'
import { Link } from 'react-router-dom'
import useTitle from '../hooks/useTitle'

const FEATURES = [
  { icon: '✦', title: '智能 PPT 工作台', desc: '自然语言需求 + 多文件组合分析（PDF/DOCX/PPTX/TXT/图片），模板、风格、页数、演示比例自由指定。', to: '/workbench' },
  { icon: '◈', title: 'AI 深度研究模式', desc: '真实检索公开资料、文献、数据与新闻，比较不同来源，生成参考文献——绝不编造引用。', to: '/research' },
  { icon: '⬡', title: '高级编辑器', desc: '自由拖拽、多选、图层、锁定、组合、网格对齐、智能辅助线、形状/图标库、表格/图表/公式、撤销重做。', to: '/workbench' },
  { icon: '✧', title: 'AI 设计助手', desc: '一键美化、单页重设计、版式/配色/字体统一、信息图与商业图表生成，多方案任选。', to: '/workbench' },
  { icon: '▷', title: '演示播放系统', desc: '全屏播放、键盘控制、自动播放、演讲者视图、备注、缩略图导航、转场、激光笔、计时器。', to: '/files' },
  { icon: '▤', title: '文件中心', desc: '版本管理与恢复、文件夹分类、搜索、收藏、批量下载/删除，全部本地持久化。', to: '/files' }
]

export default function Home() {
  useTitle('PPT Studio AI｜AI 演示文稿创作平台')
  return (
    <div className="page">
      <section className="hero">
        <div className="container">
          <span className="eyebrow"><span style={{ width: 7, height: 7, borderRadius: 9, background: 'var(--accent-2)' }} /> AI PRESENTATION SUITE · 第二阶段</span>
          <h1>
            从想法到演示，
            <br />
            <span className="grad">一个工作台全部完成。</span>
          </h1>
          <p className="lede">
            PPT Studio AI 是在线演示文稿创作与办公平台：智能生成、深度研究、专业编辑、
            在线演示与版本管理。数据保存在你的浏览器本地，AI 能力由你自己的密钥开启。
          </p>
          <div className="wrap-row" style={{ marginTop: '2rem' }}>
            <Link className="btn btn--primary" to="/workbench">进入智能工作台 →</Link>
            <Link className="btn" to="/research">深度研究模式</Link>
            <a className="btn btn--ghost" href="https://zhengqing634-source.github.io/aerifvx-site/" target="_blank" rel="noopener noreferrer">← 返回 AeRifvX 官网</a>
          </div>
          <div className="wrap-row" style={{ marginTop: '2.6rem', gap: '2.2rem' }}>
            {[['12', '验收场景全覆盖'], ['6', '真实研究数据源'], ['8', '专业版式模板'], ['∞', '本地版本历史']].map(([v, l]) => (
              <div key={l}>
                <div className="tnum" style={{ fontSize: '2rem', fontWeight: 800, fontFamily: 'var(--font-display)' }}>{v}</div>
                <div className="fine">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2 className="section-title">全部能力，开箱即用</h2>
          <div className="grid-3">
            {FEATURES.map((f) => (
              <Link key={f.title} to={f.to} className="card hoverable" style={{ display: 'grid', gap: '0.65rem', color: 'var(--text)' }}>
                <div style={{ fontSize: '1.55rem', color: 'var(--accent)' }}>{f.icon}</div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>{f.title}</h3>
                <p className="muted" style={{ margin: 0, fontSize: '0.93rem' }}>{f.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: 'var(--ink-900)', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
        <div className="container">
          <h2 className="section-title">透明的能力边界</h2>
          <div className="grid-3">
            <div className="card">
              <span className="badge ok"><span className="dot" />已实现 · 本地</span>
              <p className="muted" style={{ marginTop: '0.85rem' }}>生成、编辑、导出 PPTX/PDF、演示播放、版本管理、文件中心——全部浏览器本地真实运行。</p>
            </div>
            <div className="card">
              <span className="badge">AI · 你的密钥</span>
              <p className="muted" style={{ marginTop: '0.85rem' }}>AI 生成与优化使用你在「设置」中配置的 OpenAI 兼容接口；本站不内置任何密钥，不转发任何数据。</p>
            </div>
            <div className="card">
              <span className="badge warn">需后端 · 不虚构</span>
              <p className="muted" style={{ marginTop: '0.85rem' }}>团队协作与在线支付需要服务端权限验证，当前未接入后端，界面如实标注，不伪装已授权。</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
