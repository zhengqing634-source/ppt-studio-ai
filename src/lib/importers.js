/**
 * importers — 真实文件解析（浏览器本地完成，不上传服务器）
 * ---------------------------------------------------------------
 * PDF  → pdfjs-dist 逐页提取文本
 * DOCX → mammoth 提取正文
 * PPTX → jszip 解压 slide XML 提取文本（文字级导入，供 AI 优化重排）
 * TXT/MD → 直读
 * 图片 → dataURL，作为幻灯片素材
 */

export async function readFile(file, onProgress) {
  const name = file.name || '未命名'
  const ext = (name.split('.').pop() || '').toLowerCase()
  onProgress?.(`开始解析 ${name}`)
  if (ext === 'pdf') return { name, type: 'pdf', ...(await readPdf(file, onProgress)) }
  if (ext === 'docx') return { name, type: 'docx', ...(await readDocx(file, onProgress)) }
  if (ext === 'pptx') return { name, type: 'pptx', ...(await readPptx(file, onProgress)) }
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) return { name, type: 'image', ...(await readImage(file)) }
  if (['txt', 'md', 'csv', 'json'].includes(ext) || file.type?.startsWith('text/')) {
    const text = await file.text()
    onProgress?.(`解析完成 ${name}：${text.length} 字符`)
    return { name, type: 'text', text }
  }
  return { name, type: 'unsupported', text: '', error: `暂不支持的格式：.${ext}` }
}

async function readPdf(file, onProgress) {
  const pdfjs = await import('pdfjs-dist')
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const buf = await file.arrayBuffer()
  const doc = await pdfjs.getDocument({ data: buf }).promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) {
    onProgress?.(`解析 PDF 第 ${i}/${doc.numPages} 页`)
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    pages.push(content.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim())
  }
  onProgress?.(`PDF 解析完成：${doc.numPages} 页`)
  return { text: pages.join('\n\n'), pages }
}

async function readDocx(file, onProgress) {
  const mammoth = (await import('mammoth/mammoth.browser.js')).default
  const buf = await file.arrayBuffer()
  const result = await mammoth.extractRawText({ arrayBuffer: buf })
  onProgress?.(`DOCX 解析完成：${result.value.length} 字符`)
  return { text: result.value }
}

async function readPptx(file, onProgress) {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(file)
  const slideNames = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10))
  const pages = []
  const parser = new DOMParser()
  for (let i = 0; i < slideNames.length; i++) {
    onProgress?.(`导入 PPTX 第 ${i + 1}/${slideNames.length} 页`)
    const xml = await zip.files[slideNames[i]].async('string')
    const doc = parser.parseFromString(xml, 'application/xml')
    const texts = [...doc.getElementsByTagName('a:t')].map((n) => n.textContent).filter(Boolean)
    pages.push(texts.join('\n'))
  }
  onProgress?.(`PPTX 导入完成：${slideNames.length} 页（文字层）`)
  return { text: pages.join('\n\n'), pages }
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      resolve({ src: reader.result })
    }
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.readAsDataURL(file)
  })
}

/** 多文件组合分析：合并文本 + 素材清单 */
export function combineMaterials(parsedFiles) {
  const texts = parsedFiles.filter((f) => f.text).map((f) => `《${f.name}》\n${f.text}`)
  const images = parsedFiles.filter((f) => f.type === 'image')
  return {
    text: texts.join('\n\n---\n\n'),
    images,
    fileList: parsedFiles.map((f) => ({ name: f.name, type: f.type, chars: (f.text || '').length, error: f.error }))
  }
}
