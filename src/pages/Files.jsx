import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import useTitle from '../hooks/useTitle'
import { useUi } from '../components/Ui'
import SlideRenderer from '../components/SlideRenderer'
import {
  listProjects, saveProject, deleteProjects, duplicateProject, toggleFavorite,
  searchProjects, listFolders, saveFolders, saveWithVersion, restoreVersion, putSnapshot, getProject, uid
} from '../lib/store'
import { exportPptx, exportZip, downloadBlob, exportPdfWindow } from '../lib/exporters'
import { SLIDE_RATIOS } from '../lib/themes'

export default function Files() {
  useTitle('文件中心｜PPT Studio AI')
  const nav = useNavigate()
  const { toast, setDialog } = useUi()
  const [query, setQuery] = useState('')
  const [folder, setFolder] = useState('')
  const [favOnly, setFavOnly] = useState(false)
  const [selected, setSelected] = useState([])
  const [versionOf, setVersionOf] = useState(null) // project id
  const [, bump] = useState(0)
  const rerender = () => bump((x) => x + 1)

  const folders = listFolders()
  const projects = useMemo(() => searchProjects(query, { folder: folder || undefined, favoritesOnly: favOnly }), [query, folder, favOnly, versionOf])

  const toggleSel = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const doDelete = () => {
    if (!selected.length) return
    setDialog({
      title: `删除 ${selected.length} 个项目？`,
      body: <p className="muted">此操作会同时删除其版本历史，且不可恢复（如有需要可先导出备份）。</p>,
      danger: true,
      confirmText: '删除',
      onConfirm: () => {
        deleteProjects(selected)
        setSelected([])
        rerender()
        toast('已删除', 'ok')
      }
    })
  }

  const doBatchDownload = async () => {
    const items = listProjects().filter((p) => selected.includes(p.id))
    if (!items.length) return toast('请先选择项目', 'error')
    toast('开始打包…')
    try {
      const blob = await exportZip(items, { onProgress: (s) => toast(s) })
      downloadBlob(blob, `PPT-Studio-批量下载-${new Date().toISOString().slice(0, 10)}.zip`)
      toast('ZIP 已下载', 'ok')
    } catch (err) { toast(`打包失败：${err.message}`, 'error') }
  }

  const doExport = async (p, kind) => {
    if (kind === 'json') {
      downloadBlob(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }), `${p.name}.json`)
      return toast('JSON 已下载', 'ok')
    }
    if (kind === 'pdf') {
      const r = exportPdfWindow(p)
      return toast(r.ok ? '已打开打印窗口，请选择「另存为 PDF」' : r.error, r.ok ? 'ok' : 'error')
    }
    toast('开始导出 PPTX…')
    try {
      const blob = await exportPptx(p, { onProgress: (s) => toast(s) })
      downloadBlob(blob, `${p.name}.pptx`)
      toast('PPTX 已下载', 'ok')
    } catch (err) { toast(`导出失败：${err.message}`, 'error') }
  }

  const doNewFolder = () => {
    setDialog({
      title: '新建文件夹',
      body: <input className="input" id="folder-name" placeholder="文件夹名称" />,
      confirmText: '创建',
      onConfirm: () => {
        const name = document.getElementById('folder-name')?.value?.trim()
        if (!name) return
        saveFolders([...folders, name])
        rerender()
        toast(`已创建文件夹「${name}」`, 'ok')
      }
    })
  }

  const snapshotVersion = (p) => {
    // 保存版本并同时存整份快照（支持恢复）
    const before = getProject(p.id)
    const version = { id: uid(), at: Date.now(), note: '版本快照', slideCount: p.slides.length, diff: '手动快照' }
    const withVersion = { ...p, versions: [...(p.versions || []), version] }
    saveProject(withVersion)
    putSnapshot(p.id, version.id, withVersion)
    rerender()
    toast('已创建版本快照', 'ok')
  }

  const versionProject = versionOf ? getProject(versionOf) : null

  return (
    <div className="page">
      <div className="container" style={{ padding: '2.6rem 0 4rem' }}>
        <div className="spread">
          <div>
            <span className="eyebrow">FILE CENTER</span>
            <h1 className="section-title">文件中心</h1>
            <p className="muted">版本管理、文件夹分类、搜索、收藏与批量操作。数据保存在浏览器本地。</p>
          </div>
          <div className="wrap-row">
            <button className="btn" onClick={doNewFolder}>＋ 文件夹</button>
            <Link className="btn btn--primary" to="/workbench">＋ 新建演示文稿</Link>
          </div>
        </div>

        {/* 工具条 */}
        <div className="card" style={{ marginTop: '1.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center' }}>
          <input className="input" style={{ maxWidth: 280 }} placeholder="搜索文件名或内容…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select className="select" style={{ maxWidth: 170 }} value={folder} onChange={(e) => setFolder(e.target.value)}>
            <option value="">全部文件夹</option>
            {folders.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <button className={`chip ${favOnly ? 'active' : ''}`} onClick={() => setFavOnly(!favOnly)}>★ 仅收藏</button>
          <div style={{ flex: 1 }} />
          <span className="fine">已选 {selected.length} 项</span>
          <button className="btn btn--sm" disabled={!selected.length} onClick={doBatchDownload}>批量下载 ZIP</button>
          <button className="btn btn--sm btn--danger" disabled={!selected.length} onClick={doDelete}>批量删除</button>
        </div>

        {/* 项目卡片 */}
        {projects.length === 0 ? (
          <div className="card" style={{ marginTop: '1.5rem', textAlign: 'center', padding: '3.5rem' }}>
            <p className="muted">暂无匹配的演示文稿</p>
            <Link className="btn btn--primary" to="/workbench">去工作台创建 →</Link>
          </div>
        ) : (
          <div className="grid-3" style={{ marginTop: '1.5rem' }}>
            {projects.map((p) => {
              const R = SLIDE_RATIOS[p.ratio || '16:9']
              return (
                <div key={p.id} className="card hoverable" style={{ display: 'grid', gap: '0.85rem' }}>
                  <div className="spread">
                    <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggleSel(p.id)} />
                    <button className="btn btn--sm btn--ghost" title="收藏" onClick={() => { toggleFavorite(p.id); rerender() }}>{p.favorite ? '★' : '☆'}</button>
                  </div>
                  <div style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid var(--line)' }}>
                    <SlideRenderer slide={p.slides[0]} width={R.w} height={R.h} scale={300 / R.w} />
                  </div>
                  <div>
                    <strong>{p.name}</strong>
                    <div className="fine tnum">
                      {p.slides.length} 页 · {new Date(p.updatedAt).toLocaleString()} · {p.folder || '默认'}
                    </div>
                  </div>
                  <div className="wrap-row">
                    <button className="btn btn--sm btn--primary" onClick={() => nav(`/editor/${p.id}`)}>编辑</button>
                    <button className="btn btn--sm" onClick={() => nav(`/present/${p.id}`)}>▷ 演示</button>
                    <button className="btn btn--sm" onClick={() => setVersionOf(p.id)}>版本{(p.versions?.length || 0) > 0 ? `(${p.versions.length})` : ''}</button>
                    <button className="btn btn--sm" onClick={() => doExport(p, 'pptx')}>PPTX</button>
                    <button className="btn btn--sm" onClick={() => doExport(p, 'pdf')}>PDF</button>
                    <button className="btn btn--sm" onClick={() => { duplicateProject(p.id); rerender(); toast('已复制项目', 'ok') }}>复制</button>
                    <button className="btn btn--sm" onClick={() => snapshotVersion(p)}>存版本</button>
                    <button className="btn btn--sm btn--ghost" onClick={() => doExport(p, 'json')}>JSON</button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 版本历史抽屉 */}
      {versionProject && (
        <div className="drawer">
          <div className="dialog-head">
            <strong>版本历史 · {versionProject.name}</strong>
            <button className="btn btn--ghost btn--sm" onClick={() => setVersionOf(null)}>✕</button>
          </div>
          <div style={{ padding: '1.25rem', display: 'grid', gap: '0.85rem' }}>
            <p className="fine">每次保存/快照都会记录版本。恢复操作会以当前内容创建新版本后再还原，双向可追溯。</p>
            {(versionProject.versions || []).length === 0 && <p className="fine">暂无版本记录。</p>}
            {(versionProject.versions || []).slice().reverse().map((v) => (
              <div key={v.id} className="card" style={{ padding: '1rem 1.15rem' }}>
                <div className="spread">
                  <strong className="tnum" style={{ fontSize: '0.9rem' }}>{new Date(v.at).toLocaleString()}</strong>
                  <span className="badge off">{v.slideCount} 页</span>
                </div>
                <div className="fine" style={{ marginTop: '0.35rem' }}>{v.note} · {v.diff}</div>
                <div className="wrap-row" style={{ marginTop: '0.75rem' }}>
                  <button className="btn btn--sm" onClick={() => {
                    const r = restoreVersion(versionProject.id, v.id)
                    if (r.ok) { toast('已恢复到该版本', 'ok'); setVersionOf(null); rerender() }
                    else toast(r.error || '恢复失败：该版本缺少快照数据', 'error')
                  }}>恢复此版本</button>
                </div>
              </div>
            ))}
            <div className="card" style={{ padding: '1rem' }}>
              <strong style={{ fontSize: '0.9rem' }}>版本对比</strong>
              <p className="fine" style={{ marginTop: '0.35rem' }}>
                当前共 {versionProject.slides.length} 页；
                {(versionProject.versions || []).length > 0 && <>最近一次变更：{versionProject.versions[versionProject.versions.length - 1].diff}</>}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
