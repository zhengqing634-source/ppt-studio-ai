/**
 * themes — 模板、版式、配色、字体、形状库、图标库
 */

export const SLIDE_RATIOS = {
  '16:9': { w: 1280, h: 720, label: '宽屏 16:9' },
  '4:3': { w: 1024, h: 768, label: '标准 4:3' },
  '1:1': { w: 900, h: 900, label: '方形 1:1' }
}

export const DESIGN_STYLES = [
  { id: 'business', label: '商业' },
  { id: 'tech', label: '科技' },
  { id: 'education', label: '教育' },
  { id: 'minimal', label: '极简' },
  { id: 'creative', label: '创意' },
  { id: 'report', label: '报告' }
]

export const PALETTES = [
  { id: 'aurora', name: '极光冰蓝', bg: '#0F1722', bg2: '#16222F', text: '#EAF2FB', sub: '#9DB4CB', accent: '#8FC7FF', accent2: '#7FD6BD' },
  { id: 'boardroom', name: '董事会深蓝', bg: '#0B1A30', bg2: '#122947', text: '#F2F7FF', sub: '#A9BEDA', accent: '#4D9FFF', accent2: '#FFD166' },
  { id: 'paper', name: '纸白简约', bg: '#FFFFFF', bg2: '#F3F6FA', text: '#1B2430', sub: '#5B6B7F', accent: '#2563EB', accent2: '#0EA5A4' },
  { id: 'forest', name: '深林绿', bg: '#0C1D17', bg2: '#123126', text: '#ECF7F1', sub: '#A3C6B5', accent: '#34D399', accent2: '#FBBF24' },
  { id: 'sunset', name: '日落暖橙', bg: '#20130B', bg2: '#33200F', text: '#FFF4E9', sub: '#D7B394', accent: '#FB923C', accent2: '#F472B6' },
  { id: 'mono', name: '黑白高对比', bg: '#101010', bg2: '#1C1C1C', text: '#FAFAFA', sub: '#B5B5B5', accent: '#FFFFFF', accent2: '#888888' }
]

export const FONTS = {
  display: "'Sora', 'Noto Sans SC', sans-serif",
  body: "'Manrope', 'Noto Sans SC', sans-serif",
  mono: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
  serif: "'Georgia', 'Noto Serif SC', serif"
}

export const TEMPLATES = [
  { id: 'aurora', name: 'Aurora 极光', palette: 'aurora', style: 'tech', desc: '深色冰蓝科技风' },
  { id: 'boardroom', name: 'Boardroom 董事会', palette: 'boardroom', style: 'business', desc: '稳重商务深蓝' },
  { id: 'paper', name: 'Paper 纸感', palette: 'paper', style: 'minimal', desc: '浅色极简阅读风' },
  { id: 'forest', name: 'Forest 深林', palette: 'forest', style: 'report', desc: '绿色报告风' },
  { id: 'sunset', name: 'Sunset 日落', palette: 'sunset', style: 'creative', desc: '暖橙创意风' },
  { id: 'mono', name: 'Mono 黑白', palette: 'mono', style: 'minimal', desc: '高对比黑白' },
  { id: 'classroom', name: 'Classroom 课堂', palette: 'paper', style: 'education', desc: '教育课件风' },
  { id: 'launch', name: 'Launch 发布会', palette: 'aurora', style: 'business', desc: '产品发布大字报' }
]

/* ---------------- 版式 ---------------- */
// 每个版式返回元素布局（坐标基于 1280×720，生成时按实际画布等比缩放）
export const LAYOUTS = {
  cover: (ctx) => [
    { type: 'text', x: 90, y: 230, w: 1100, h: 120, props: { text: ctx.title, size: 58, weight: 800, color: ctx.p.text, font: 'display', align: 'left' } },
    { type: 'text', x: 92, y: 370, w: 940, h: 70, props: { text: ctx.subtitle, size: 24, weight: 400, color: ctx.p.sub, font: 'body', align: 'left' } },
    { type: 'text', x: 92, y: 560, w: 700, h: 44, props: { text: ctx.footer || '', size: 16, weight: 500, color: ctx.p.accent, font: 'mono', align: 'left' } },
    { type: 'shape', x: 92, y: 480, w: 140, h: 6, props: { shape: 'rect', fill: ctx.p.accent, radius: 3 } }
  ],
  section: (ctx) => [
    { type: 'text', x: 90, y: 180, w: 500, h: 70, props: { text: ctx.kicker || 'SECTION', size: 18, weight: 700, color: ctx.p.accent, font: 'mono', align: 'left' } },
    { type: 'text', x: 90, y: 280, w: 1100, h: 160, props: { text: ctx.title, size: 46, weight: 800, color: ctx.p.text, font: 'display', align: 'left' } },
    { type: 'shape', x: 90, y: 470, w: 1000, h: 2, props: { shape: 'rect', fill: ctx.p.sub, opacity: 0.35 } }
  ],
  bullets: (ctx) => [
    { type: 'text', x: 84, y: 78, w: 1110, h: 84, props: { text: ctx.title, size: 38, weight: 800, color: ctx.p.text, font: 'display', align: 'left' } },
    { type: 'shape', x: 86, y: 172, w: 86, h: 5, props: { shape: 'rect', fill: ctx.p.accent, radius: 3 } },
    ...ctx.bullets.slice(0, 6).map((b, i) => ({
      type: 'text', x: 110, y: 226 + i * 74, w: 1050, h: 60,
      props: { text: `•  ${b}`, size: 22, weight: 500, color: i === 0 ? ctx.p.text : ctx.p.sub, font: 'body', align: 'left' }
    }))
  ],
  twoColumn: (ctx) => [
    { type: 'text', x: 84, y: 78, w: 1110, h: 84, props: { text: ctx.title, size: 38, weight: 800, color: ctx.p.text, font: 'display', align: 'left' } },
    { type: 'shape', x: 86, y: 172, w: 86, h: 5, props: { shape: 'rect', fill: ctx.p.accent, radius: 3 } },
    { type: 'shape', x: 84, y: 218, w: 530, h: 400, props: { shape: 'roundRect', fill: ctx.p.bg2, stroke: ctx.p.accent, strokeWidth: 1, radius: 16 } },
    { type: 'shape', x: 666, y: 218, w: 530, h: 400, props: { shape: 'roundRect', fill: ctx.p.bg2, stroke: 'transparent', strokeWidth: 0, radius: 16 } },
    { type: 'text', x: 116, y: 250, w: 470, h: 330, props: { text: ctx.col1 || '', size: 20, weight: 500, color: ctx.p.text, font: 'body', align: 'left' } },
    { type: 'text', x: 698, y: 250, w: 470, h: 330, props: { text: ctx.col2 || '', size: 20, weight: 500, color: ctx.p.sub, font: 'body', align: 'left' } }
  ],
  data: (ctx) => [
    { type: 'text', x: 84, y: 78, w: 1110, h: 84, props: { text: ctx.title, size: 38, weight: 800, color: ctx.p.text, font: 'display', align: 'left' } },
    { type: 'shape', x: 86, y: 172, w: 86, h: 5, props: { shape: 'rect', fill: ctx.p.accent, radius: 3 } },
    ...(ctx.stats || []).slice(0, 4).map((s, i) => ({
      type: 'text', x: 92 + i * 295, y: 240, w: 270, h: 130,
      props: { text: `${s.value}\n${s.label}`, size: 20, weight: 700, color: ctx.p.text, font: 'display', align: 'center' }
    })),
    { type: 'chart', x: 92, y: 410, w: 1090, h: 250, props: { chartType: ctx.chartType || 'bar', title: ctx.chartTitle || '', data: ctx.chartData || [], palette: [ctx.p.accent, ctx.p.accent2, ctx.p.sub] } }
  ],
  quote: (ctx) => [
    { type: 'text', x: 120, y: 200, w: 1040, h: 220, props: { text: `“${ctx.quote || ctx.title}”`, size: 36, weight: 600, color: ctx.p.text, font: 'serif', align: 'center' } },
    { type: 'text', x: 120, y: 460, w: 1040, h: 60, props: { text: ctx.author || '', size: 20, weight: 500, color: ctx.p.accent, font: 'body', align: 'center' } }
  ],
  imageFocus: (ctx) => [
    { type: 'text', x: 84, y: 78, w: 1110, h: 84, props: { text: ctx.title, size: 38, weight: 800, color: ctx.p.text, font: 'display', align: 'left' } },
    { type: 'shape', x: 86, y: 172, w: 86, h: 5, props: { shape: 'rect', fill: ctx.p.accent, radius: 3 } },
    ...(ctx.image ? [{ type: 'image', x: 84, y: 218, w: 700, h: 420, props: { src: ctx.image, fit: 'cover', radius: 14 } }] : [{ type: 'shape', x: 84, y: 218, w: 700, h: 420, props: { shape: 'roundRect', fill: ctx.p.bg2, radius: 14 } }]),
    { type: 'text', x: 830, y: 250, w: 360, h: 360, props: { text: ctx.caption || '', size: 20, weight: 500, color: ctx.p.sub, font: 'body', align: 'left' } }
  ],
  closing: (ctx) => [
    { type: 'text', x: 120, y: 260, w: 1040, h: 130, props: { text: ctx.title || '谢谢观看', size: 56, weight: 800, color: ctx.p.text, font: 'display', align: 'center' } },
    { type: 'text', x: 120, y: 410, w: 1040, h: 60, props: { text: ctx.subtitle || '', size: 22, weight: 400, color: ctx.p.sub, font: 'body', align: 'center' } },
    { type: 'shape', x: 570, y: 510, w: 140, h: 5, props: { shape: 'rect', fill: ctx.p.accent, radius: 3 } }
  ]
}

/* ---------------- 形状库 ---------------- */
export const SHAPES = [
  { id: 'rect', label: '矩形' },
  { id: 'roundRect', label: '圆角矩形' },
  { id: 'ellipse', label: '椭圆' },
  { id: 'triangle', label: '三角形' },
  { id: 'arrow', label: '箭头' },
  { id: 'star', label: '星形' },
  { id: 'line', label: '直线' },
  { id: 'quote', label: '引号块' }
]

/* ---------------- 图标库（内联 SVG path） ---------------- */
export const ICONS = [
  { id: 'rocket', label: '火箭', path: 'M12 2c3 2 5 6 5 10l3 4-4-1a7 7 0 0 1-8 0l-4 1 3-4c0-4 2-8 5-10zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  { id: 'chart', label: '图表', path: 'M4 20h16v2H2V2h2v18zm4-2V9h3v9H8zm5 0V4h3v14h-3zm5 0v-6h3v6h-3z' },
  { id: 'shield', label: '盾牌', path: 'M12 2l8 3v6c0 5-3.5 9.4-8 11-4.5-1.6-8-6-8-11V5l8-3zm-1 13l6-6-1.4-1.4L11 12.2 8.4 9.6 7 11l4 4z' },
  { id: 'globe', label: '地球', path: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm7.9 9h-3.4a15.6 15.6 0 0 0-1.2-6.3A8 8 0 0 1 19.9 11zM12 4.1c.9 1.3 2 3.7 2.4 6.9H9.6c.4-3.2 1.5-5.6 2.4-6.9zM4.1 13h3.4c.1 2.3.5 4.4 1.2 6.3A8 8 0 0 1 4.1 13zm3.4-2H4.1a8 8 0 0 1 4.6-6.3A15.6 15.6 0 0 0 7.5 11zm4.5 8.9c-.9-1.3-2-3.7-2.4-6.9h4.8c-.4 3.2-1.5 5.6-2.4 6.9zm3.3-.6c.7-1.9 1.1-4 1.2-6.3h3.4a8 8 0 0 1-4.6 6.3z' },
  { id: 'idea', label: '灵感', path: 'M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2zM9 19h6v1a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-1z' },
  { id: 'doc', label: '文档', path: 'M6 2h9l5 5v15H6V2zm8 1.5V8h4.5L14 3.5zM8 12h8v2H8v-2zm0 4h8v2H8v-2z' },
  { id: 'team', label: '团队', path: 'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3.3 2.7-6 6-6s6 2.7 6 6H2zm14-5.7c2.8.5 5 2.9 5 5.7h-4c0-1.8-.5-3.5-1-5.7z' },
  { id: 'target', label: '目标', path: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z' }
]

/* ---------------- 信息图 / 图表数据模板 ---------------- */
export const SAMPLE_CHARTS = {
  bar: { labels: ['Q1', 'Q2', 'Q3', 'Q4'], series: [{ name: '2025', values: [42, 58, 71, 93] }, { name: '2026', values: [55, 69, 88, 110] }] },
  line: { labels: ['1月', '2月', '3月', '4月', '5月', '6月'], series: [{ name: '增长', values: [12, 26, 38, 52, 71, 96] }] },
  pie: { labels: ['产品 A', '产品 B', '产品 C', '其他'], series: [{ name: '占比', values: [42, 28, 19, 11] }] }
}

export function getPalette(id) {
  return PALETTES.find((p) => p.id === id) || PALETTES[0]
}

export function getTemplate(id) {
  return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0]
}
