/**
 * aiSharedConfig — 站点级共享 AI 配置（让访客无需自备密钥即可生成）
 * ---------------------------------------------------------------
 * ⚠️ 安全说明（重要）：
 * 本文件会打包进浏览器可见的 JS。任何写在这里的密钥都会被网站访客看到。
 * 因此密钥默认不写入仓库。两种启用方式：
 *
 *   A（推荐 · 安全）proxyUrl 指向服务端代理（见 serverless/ai-proxy.worker.js）：
 *      密钥保存在代理的环境变量中，前端零泄漏，用户点击「生成」直接调用。
 *
 *   B（风险自担）直接填写 endpoint / apiKey / model：
 *      仅当该 key 已设置用量上限、可随时撤销时才可接受；
 *      写入即等于向全网公开，请勿提交到公开仓库。
 */
export const SHARED_AI = {
  proxyUrl: '', // 方式 A：如 https://your-worker.example.workers.dev
  endpoint: '', // 方式 B：如 https://api.openai.com/v1
  apiKey: '', //   方式 B：密钥（勿提交公开仓库）
  model: 'gpt-4o-mini'
}

/** 共享 AI 是否可用（用户自带密钥优先于共享配置） */
export function sharedAiReady() {
  return !!(SHARED_AI.proxyUrl || (SHARED_AI.endpoint && SHARED_AI.apiKey))
}
