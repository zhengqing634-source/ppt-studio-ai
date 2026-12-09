/**
 * store — 本地数据层（localStorage 持久化）
 * ---------------------------------------------------------------
 * 真实实现：项目、页面、版本历史、文件夹、收藏、搜索、AI 配置、额度、价格配置。
 * 明确边界：团队协作/支付为「需后端」能力，本地仅存演示数据并做 fail-closed 校验。
 */
const NS = 'pptstudio:'
const listeners = new Set()

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(NS + key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(NS + key, JSON.stringify(value))
    listeners.forEach((fn) => fn(key))
    return { ok: true }
  } catch (err) {
    return { ok: false, error: String(err && err.name === 'QuotaExceededError' ? '本地存储空间不足，请删除部分项目或移除大图片后重试' : err) }
  }
}

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

/* ---------------- 设置（AI BYOK / 价格 / 计划） ---------------- */

export const DEFAULT_SETTINGS = {
  ai: { endpoint: '', apiKey: '', model: 'gpt-4o-mini', enabled: false },
  plan: 'free',
  pricing: {
    free: { name: 'Free', priceCny: 0, aiCalls: 20, storageMb: 50, pptPerMonth: 5, templates: '基础模板', export: 'PPTX（含水印）', collab: false },
    pro: { name: 'Pro', priceCny: 39, aiCalls: 500, storageMb: 2048, pptPerMonth: 100, templates: '全部模板', export: 'PPTX / PDF', collab: false },
    business: { name: 'Business', priceCny: 199, aiCalls: 5000, storageMb: 20480, pptPerMonth: 1000, templates: '全部模板 + 品牌定制', export: 'PPTX / PDF / 批量', collab: true }
  },
  usage: { aiCalls: 0, pptCount: 0, periodStart: '' }
}

export function getSettings() {
  const s = read('settings', null) || DEFAULT_SETTINGS
  return { ...DEFAULT_SETTINGS, ...s, ai: { ...DEFAULT_SETTINGS.ai, ...(s.ai || {}) }, pricing: { ...DEFAULT_SETTINGS.pricing, ...(s.pricing || {}) }, usage: { ...DEFAULT_SETTINGS.usage, ...(s.usage || {}) } }
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch }
  return write('settings', next)
}

/** 额度检查（本地计数；服务端计费需后端） */
export function quotaCheck(kind) {
  const s = getSettings()
  const plan = s.pricing[s.plan] || s.pricing.free
  const used = s.usage[kind] || 0
  return { ok: used < plan[kind], used, limit: plan[kind] }
}

export function quotaConsume(kind, n = 1) {
  const s = getSettings()
  s.usage[kind] = (s.usage[kind] || 0) + n
  if (!s.usage.periodStart) s.usage.periodStart = new Date().toISOString().slice(0, 7)
  return write('settings', s)
}

/* ---------------- 项目 / 页面 / 版本 ---------------- */

export function listProjects() {
  return read('projects', [])
}

export function getProject(id) {
  return listProjects().find((p) => p.id === id) || null
}

export function saveProject(project) {
  const all = listProjects()
  const idx = all.findIndex((p) => p.id === project.id)
  const next = { ...project, updatedAt: Date.now() }
  if (idx >= 0) all[idx] = next
  else all.unshift(next)
  return write('projects', all)
}

/** 保存并创建版本快照（带变更摘要） */
export function saveWithVersion(project, changeNote) {
  const prev = getProject(project.id)
  const version = {
    id: uid(),
    at: Date.now(),
    note: changeNote || '手动保存',
    slideCount: project.slides.length,
    diff: diffSummary(prev, project)
  }
  const versions = [...(project.versions || []), version].slice(-60)
  return saveProject({ ...project, versions })
}

export function restoreVersion(projectId, versionId) {
  // 版本对比恢复：历史版本保存整份快照（storeVersions 内）
  const snapshot = read('snapshots', {})[`${projectId}:${versionId}`]
  const project = getProject(projectId)
  if (!project || !snapshot) return { ok: false, error: '未找到该版本快照' }
  const version = {
    id: uid(),
    at: Date.now(),
    note: `恢复至版本 ${new Date(snapshot.at).toLocaleString()}`,
    slideCount: snapshot.project.slides.length,
    diff: diffSummary(project, snapshot.project)
  }
  return saveProject({ ...snapshot.project, id: projectId, versions: [...(project.versions || []), version] })
}

export function putSnapshot(projectId, versionId, project) {
  const all = read('snapshots', {})
  all[`${projectId}:${versionId}`] = { at: Date.now(), project }
  const keys = Object.keys(all)
  if (keys.length > 40) {
    keys.sort((a, b) => all[a].at - all[b].at)
    keys.slice(0, keys.length - 40).forEach((k) => delete all[k])
  }
  return write('snapshots', all)
}

function diffSummary(prev, next) {
  if (!prev) return `新建项目，${next.slides.length} 页`
  const a = prev.slides.length
  const b = next.slides.length
  const parts = []
  if (a !== b) parts.push(`页数 ${a}→${b}`)
  const titleChanged = (prev.slides[0] && prev.slides[0].title) !== (next.slides[0] && next.slides[0].title)
  if (titleChanged) parts.push('标题变更')
  return parts.length ? parts.join('，') : '内容微调'
}

export function deleteProjects(ids) {
  const all = listProjects().filter((p) => !ids.includes(p.id))
  return write('projects', all)
}

export function duplicateProject(id) {
  const p = getProject(id)
  if (!p) return { ok: false }
  const copy = {
    ...JSON.parse(JSON.stringify(p)),
    id: uid(),
    name: `${p.name} · 副本`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    versions: [],
    favorite: false
  }
  return saveProject(copy)
}

/* ---------------- 文件夹 / 收藏 / 搜索 ---------------- */

export function listFolders() {
  return read('folders', ['默认'])
}

export function saveFolders(folders) {
  return write('folders', [...new Set(folders)])
}

export function toggleFavorite(id) {
  const p = getProject(id)
  if (!p) return { ok: false }
  return saveProject({ ...p, favorite: !p.favorite })
}

export function searchProjects(query, { folder, favoritesOnly } = {}) {
  const q = (query || '').trim().toLowerCase()
  return listProjects().filter((p) => {
    if (folder && p.folder !== folder) return false
    if (favoritesOnly && !p.favorite) return false
    if (!q) return true
    const hay = [p.name, ...(p.slides || []).map((s) => `${s.title || ''} ${(s.elements || []).map((e) => e.props?.text || e.props?.latex || '').join(' ')}`)].join(' ').toLowerCase()
    return hay.includes(q)
  })
}

/* ---------------- AI 调用记录（可追溯） ---------------- */

export function logAiCall(kind, ok, detail) {
  const logs = read('ailogs', [])
  logs.unshift({ at: Date.now(), kind, ok, detail: String(detail || '').slice(0, 300) })
  return write('ailogs', logs.slice(0, 100))
}

export function listAiLogs() {
  return read('ailogs', [])
}

/* ---------------- 全量导出 / 导入（数据管理） ---------------- */

export function exportAllData() {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    projects: listProjects(),
    folders: listFolders(),
    settings: getSettings(),
    snapshots: read('snapshots', {})
  }
}

export function importAllData(json) {
  if (!json || !Array.isArray(json.projects)) return { ok: false, error: '数据格式不正确' }
  write('projects', json.projects)
  if (Array.isArray(json.folders)) write('folders', json.folders)
  if (json.settings) write('settings', json.settings)
  if (json.snapshots) write('snapshots', json.snapshots)
  return { ok: true }
}

/* ---------------- 团队协作（演示数据 · 需后端权限验证） ----------------
 * backendEnabled=false：所有写操作 fail-closed，绝不伪装已授权。
 */
export const TEAM_BACKEND_ENABLED = false

export function getTeam(projectId) {
  return read(`team:${projectId}`, {
    members: [{ id: 'owner', name: '我（所有者）', role: 'owner', status: 'active' }],
    comments: [],
    invites: []
  })
}

export function teamAction(projectId, action, payload) {
  if (!TEAM_BACKEND_ENABLED) {
    return { ok: false, backendRequired: true, error: '团队协作需要后端权限验证，当前未接入服务端，操作未执行。' }
  }
  return { ok: false, backendRequired: true, error: '未接入后端' }
}

export function addLocalComment(projectId, text) {
  const team = getTeam(projectId)
  team.comments.push({ id: uid(), at: Date.now(), author: '我（本地演示）', text, resolved: false })
  return write(`team:${projectId}`, team)
}
