export type KnowledgeBaseInfo = {
  id: string
  name: string
  provider: 'openai' | 'ollama'
  connectionId: string | null
  model: string
  dimensions: number
  createdAt: string
}
export type KnowledgeDocumentInfo = {
  id: string
  name: string
  status: string
  errorCode: string | null
  activeGeneration: string | null
  chunkCount: number
  createdAt: string
}
export type SearchHit = {
  id: string
  content: string
  documentName: string
  startLine: number
  endLine: number
  score: number
}
export const providerNames: Record<KnowledgeBaseInfo['provider'], string> = {
  ollama: '本地 Ollama',
  openai: '云端兼容接口',
}
export const documentStatusNames: Record<string, string> = {
  queued: '排队中',
  processing: '入库中',
  ready: '可检索',
  failed: '入库失败',
  deleted: '已删除',
}
// 只解释服务端的安全错误代码，不显示供应商正文。
const hints: Record<string, string> = {
  OLLAMA_UNAVAILABLE: 'Ollama 服务未启动或无法连接',
  OLLAMA_MODEL_NOT_FOUND: 'Ollama 中没有下载该嵌入模型',
  OLLAMA_EMBEDDING_FAILED: 'Ollama 向量化失败',
  INVALID_EMBEDDING_DIMENSIONS: '模型输出维度与知识库配置不一致',
  EMBEDDING_CONNECTION_UNAVAILABLE: '嵌入模型连接不存在或已停用',
  EMBEDDING_QUOTA_EXCEEDED: '嵌入服务额度不足',
  EMBEDDING_RATE_LIMITED: '嵌入服务限流，稍后可重建',
  DOCUMENT_CHUNK_LIMIT: '文档分段超过 300 段',
  STALE_INGESTION: '入库期间文档已被删除或重建',
  INGESTION_FAILED: '入库失败，可重建重试',
}
export function errorHint(code: string) {
  if (hints[code]) return hints[code]
  if (code.startsWith('VECTOR_STORE_')) return '向量服务请求失败'
  if (code.startsWith('EMBEDDING_PROVIDER_')) return '嵌入服务拒绝了请求，请检查模型连接'
  return ''
}
